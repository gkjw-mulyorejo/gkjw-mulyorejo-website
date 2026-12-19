import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { getPagination, paginationMeta } from "@/lib/api/pagination";
import {
  getRateLimit,
  rateLimitHeaders,
  recordRateLimitFailure,
} from "@/lib/rate-limit";
import { hashValue } from "@/lib/security/hash";
import {
  assertImageMagicBytes,
  deletePublicImage,
  uploadPublicImage,
} from "@/lib/cloudinary";
import type { AuthSession } from "@/modules/auth/types";
import { requirePermission } from "@/modules/auth/session";
import { recordAudit } from "@/modules/audit-log/service";
import {
  type AnnouncementCreateInput,
  type AnnouncementListQuery,
  type AnnouncementUpdateInput,
  type FooterUpdateInput,
  type LogoUploadFormInput,
  type NavigationCreateInput,
  type NavigationLinkType,
  type NavigationListQuery,
  type NavigationLocation,
  type NavigationReorderInput,
  type NavigationUpdateInput,
  type SettingsUpdateInput,
  type ThemeCreateInput,
  type ThemeHeroFormInput,
  type ThemeUpdateInput,
} from "./schemas";
import {
  buildNavigationTree,
  toAnnouncement,
  toFooter,
  toNavigationItem,
  toPublicSiteConfig,
  toTheme,
  toWebsiteSettings,
  type AnnouncementLike,
  type NavigationItemLike,
  type SeasonalThemeLike,
  type SocialLink,
  type WebsiteSettingsLike,
} from "./serializers";
import {
  hasSufficientContrast,
  isAnnouncementPublic,
  isValidNavigationUrl,
  resolveEffectiveThemeId,
} from "./utils";

const PUBLIC_CACHE_TAGS = ["site:config", "site:announcements", "site:theme", "site:all"];
const READ_LIMIT = 240;
const MUTATION_LIMIT = 60;
const UPLOAD_LIMIT = 20;
const PUBLIC_READ_LIMIT = 240;
const MAX_IMAGE_SIZE_BYTES = 5_242_880;
const MAX_FAVICON_SIZE_BYTES = 1_048_576;
const COVER_MIN_RATIO = 1.76;
const COVER_MAX_RATIO = 1.7956;
const OG_MIN_RATIO = 1.75;
const OG_MAX_RATIO = 1.92;

const DEFAULT_SETTINGS = {
  id: 1,
  churchName: "GKJW Jemaat Mulyorejo",
  tagline: "Bersekutu, Melayani, Bersaksi",
  description: "Website resmi GKJW Jemaat Mulyorejo.",
  logoUrl: null,
  logoAltText: null,
  faviconUrl: null,
  address: null,
  phone: null,
  whatsapp: null,
  email: null,
  mapUrl: null,
  socialLinks: [],
  footerAbout: null,
  footerCopyright: "© {year} GKJW Jemaat Mulyorejo",
  metaTitle: null,
  metaDescription: null,
  ogImageUrl: null,
  timezone: "Asia/Jakarta",
} as const;

function actorContext(actor: AuthSession) {
  return {
    userId: actor.user.id,
    label: actor.user.fullName,
    role: actor.user.roles.length > 0 ? actor.user.roles.join(",") : null,
  };
}

function invalidateSiteCache(): void {
  for (const tag of PUBLIC_CACHE_TAGS) {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Cache tag hanya tersedia di konteks request Next.js.
    }
  }
}

async function enforceActorRateLimit(
  actor: AuthSession,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = `website-config:${scope}:${hashValue(actor.user.id)}`;
  const state = await getRateLimit(key, limit);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan konfigurasi website. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, windowSeconds);
}

async function enforcePublicRateLimit(ip: string | null): Promise<void> {
  const key = `website-config:public:${hashValue(ip ?? "unknown")}`;
  const state = await getRateLimit(key, PUBLIC_READ_LIMIT);

  if (!state.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak permintaan konfigurasi website. Coba lagi nanti.",
      undefined,
      rateLimitHeaders(state),
    );
  }

  await recordRateLimitFailure(key, 60);
}

function assertStaleData(expectedUpdatedAt: string, actual: Date): void {
  if (
    Math.abs(new Date(expectedUpdatedAt).getTime() - actual.getTime()) > 1_000
  ) {
    throw new ApiError(
      409,
      "WEB_STALE_DATA",
      "Data sudah diubah pengguna lain. Muat ulang halaman.",
    );
  }
}

function fallbackSettings(now = new Date()): WebsiteSettingsLike {
  return {
    ...DEFAULT_SETTINGS,
    socialLinks: [],
    updatedAt: now,
  };
}

async function ensureSettings(db: typeof prisma | Prisma.TransactionClient) {
  return db.websiteSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      churchName: DEFAULT_SETTINGS.churchName,
      tagline: DEFAULT_SETTINGS.tagline,
      description: DEFAULT_SETTINGS.description,
      footerCopyright: DEFAULT_SETTINGS.footerCopyright,
      timezone: DEFAULT_SETTINGS.timezone,
    },
    update: {},
  });
}

function normalizeSocialLinks(input: SocialLink[]): SocialLink[] {
  if (input.length > 6) {
    throw new ApiError(422, "WEB_SOCIAL_LIMIT", "Maksimal 6 tautan sosial.");
  }

  const platforms = new Set<string>();

  for (const item of input) {
    if (platforms.has(item.platform)) {
      throw new ApiError(
        422,
        "WEB_SOCIAL_DUPLICATE",
        "Platform sosial duplikat.",
      );
    }

    platforms.add(item.platform);

    if (!isValidNavigationUrl("EXTERNAL", item.url)) {
      throw new ApiError(
        422,
        "WEB_SOCIAL_URL_INVALID",
        "URL sosial harus https.",
      );
    }
  }

  return input.map((item) => ({
    platform: item.platform,
    url: item.url.trim(),
  }));
}

function assertMetaLength(input: Pick<SettingsUpdateInput, "metaTitle" | "metaDescription">): void {
  if (input.metaTitle && input.metaTitle.length > 60) {
    throw new ApiError(
      422,
      "WEB_META_TITLE_TOO_LONG",
      "Meta title maksimal 60 karakter.",
    );
  }

  if (input.metaDescription && input.metaDescription.length > 160) {
    throw new ApiError(
      422,
      "WEB_META_DESCRIPTION_TOO_LONG",
      "Meta description maksimal 160 karakter.",
    );
  }
}

function assertNavigationUrl(linkType: NavigationLinkType, url: string): void {
  if (!isValidNavigationUrl(linkType, url)) {
    throw new ApiError(
      422,
      "WEB_NAV_URL_INVALID",
      linkType === "INTERNAL"
        ? "URL internal harus diawali / dan tidak boleh menuju CMS."
        : "URL eksternal harus menggunakan https://.",
    );
  }
}

async function findNavigationOrThrow(
  db: typeof prisma | Prisma.TransactionClient,
  id: string,
): Promise<NavigationItemLike> {
  const item = await db.navigationItem.findUnique({ where: { id } });

  if (!item) {
    throw new ApiError(
      404,
      "WEB_NAV_NOT_FOUND",
      "Item navigasi tidak ditemukan.",
    );
  }

  return item;
}

async function resolveNavigationParent(
  db: typeof prisma | Prisma.TransactionClient,
  location: NavigationLocation | string,
  parentId: string | null,
  itemId?: string,
): Promise<NavigationItemLike | null> {
  if (!parentId) {
    return null;
  }

  const parent = await db.navigationItem.findUnique({ where: { id: parentId } });

  if (!parent || parent.location !== location) {
    throw new ApiError(
      422,
      "WEB_NAV_PARENT_INVALID",
      "Induk menu tidak valid.",
    );
  }

  if (parent.parentId !== null || parent.id === itemId) {
    throw new ApiError(
      422,
      "WEB_NAV_DEPTH",
      "Submenu maksimal dua level.",
    );
  }

  return parent;
}

async function assertNavigationLabelUnique(
  db: typeof prisma | Prisma.TransactionClient,
  location: string,
  parentId: string | null,
  label: string,
  excludeId?: string,
): Promise<void> {
  const owner = await db.navigationItem.findFirst({
    where: {
      location,
      parentId,
      label: { equals: label, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (owner) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Label menu sudah dipakai pada induk yang sama.",
    );
  }
}

function assertHeaderLimit(rows: Array<{ parentId: string | null }>): void {
  const total = rows.length;
  const topLevel = rows.filter((row) => row.parentId === null).length;

  if (topLevel > 7 || total > 12) {
    throw new ApiError(
      422,
      "WEB_NAV_LIMIT",
      "Batas item navigasi header tercapai.",
    );
  }
}

function assertFooterLimit(
  rows: Array<{ id: string; parentId: string | null; groupLabel: string | null }>,
): void {
  const groups = new Set(
    rows
      .filter((row) => row.parentId === null && row.groupLabel !== null)
      .map((row) => row.groupLabel as string),
  );

  if (groups.size > 4) {
    throw new ApiError(
      422,
      "WEB_NAV_LIMIT",
      "Maksimal 4 grup footer.",
    );
  }

  for (const group of rows.filter((row) => row.parentId === null)) {
    const childCount = rows.filter((row) => row.parentId === group.id).length;

    if (childCount > 8) {
      throw new ApiError(
        422,
        "WEB_NAV_LIMIT",
        "Maksimal 8 tautan per grup footer.",
      );
    }
  }
}

async function assertNavigationLimits(
  db: typeof prisma | Prisma.TransactionClient,
  location: string,
): Promise<void> {
  const rows = await db.navigationItem.findMany({
    where: { location },
    select: { id: true, parentId: true, groupLabel: true },
  });

  if (location === "HEADER") {
    assertHeaderLimit(rows);
  } else {
    assertFooterLimit(rows);
  }
}

function footerGroupInput(
  location: string,
  input: { groupLabel?: string | null; groupOrder?: number },
  parent: NavigationItemLike | null,
  existing?: NavigationItemLike,
): { groupLabel: string | null; groupOrder: number } {
  if (location === "HEADER") {
    return { groupLabel: null, groupOrder: 0 };
  }

  if (parent) {
    if (!parent.groupLabel) {
      throw new ApiError(
        422,
        "WEB_NAV_PARENT_INVALID",
        "Induk grup footer tidak valid.",
      );
    }

    return {
      groupLabel: parent.groupLabel,
      groupOrder: parent.groupOrder,
    };
  }

  const groupLabel =
    input.groupLabel !== undefined
      ? input.groupLabel
      : (existing?.groupLabel ?? null);

  if (!groupLabel || groupLabel.trim().length === 0) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Nama grup footer wajib diisi.",
    );
  }

  return {
    groupLabel,
    groupOrder: input.groupOrder ?? existing?.groupOrder ?? 0,
  };
}

async function navigationWithChildren(
  db: typeof prisma | Prisma.TransactionClient,
  id: string,
) {
  const item = await findNavigationOrThrow(db, id);
  const children = await db.navigationItem.findMany({
    where: { parentId: id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return {
    ...toNavigationItem(item),
    children: children.map(toNavigationItem),
  };
}

export async function listNavigation(
  actor: AuthSession,
  query: NavigationListQuery,
) {
  requirePermission(actor, "website_config.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const rows = await prisma.navigationItem.findMany({
    where: { location: query.location },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return buildNavigationTree(rows, query.includeInactive);
}

export async function createNavigation(
  actor: AuthSession,
  input: NavigationCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);
  assertNavigationUrl(input.linkType as NavigationLinkType, input.url);

  const parent = await resolveNavigationParent(
    prisma,
    input.location,
    input.parentId ?? null,
  );
  const group = footerGroupInput(input.location, input, parent);

  const created = await prisma.$transaction(
    async (tx) => {
      await assertNavigationLabelUnique(
        tx,
        input.location,
        input.parentId ?? null,
        input.label,
      );

      const item = await tx.navigationItem.create({
        data: {
          location: input.location,
          parentId: input.parentId ?? null,
          groupLabel: group.groupLabel,
          groupOrder: group.groupOrder,
          label: input.label,
          linkType: input.linkType,
          url: input.url,
          target: input.target,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
          createdBy: actor.user.id,
          updatedBy: actor.user.id,
        },
      });

      await assertNavigationLimits(tx, input.location);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "NAVIGATION_CREATED",
          module: "website_config",
          entityType: "navigation_item",
          entityId: item.id,
          description: "Membuat item navigasi",
          metadata: {
            location: item.location,
            label: item.label,
            parentId: item.parentId,
          },
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return { ...toNavigationItem(created), children: [] };
}

export async function updateNavigation(
  actor: AuthSession,
  id: string,
  input: NavigationUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findNavigationOrThrow(prisma, id);

  if (input.linkType !== undefined || input.url !== undefined) {
    assertNavigationUrl(
      (input.linkType ?? existing.linkType) as NavigationLinkType,
      input.url ?? existing.url,
    );
  }

  const parentId =
    input.parentId !== undefined ? input.parentId : existing.parentId;
  const parent = await resolveNavigationParent(
    prisma,
    existing.location,
    parentId,
    id,
  );
  const group = footerGroupInput(existing.location, input, parent, existing);

  if (parentId !== null) {
    const childCount = await prisma.navigationItem.count({
      where: { parentId: id },
    });

    if (childCount > 0) {
      throw new ApiError(
        422,
        "WEB_NAV_DEPTH",
        "Menu yang memiliki submenu tidak dapat dipindahkan ke level 2.",
      );
    }
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      if (input.label !== undefined) {
        await assertNavigationLabelUnique(
          tx,
          existing.location,
          parentId,
          input.label,
          id,
        );
      }

      const item = await tx.navigationItem.update({
        where: { id },
        data: {
          parentId,
          groupLabel: group.groupLabel,
          groupOrder: group.groupOrder,
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.linkType !== undefined ? { linkType: input.linkType } : {}),
          ...(input.url !== undefined ? { url: input.url } : {}),
          ...(input.target !== undefined ? { target: input.target } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedBy: actor.user.id,
        },
      });

      await assertNavigationLimits(tx, existing.location);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "NAVIGATION_UPDATED",
          module: "website_config",
          entityType: "navigation_item",
          entityId: id,
          description: "Mengubah item navigasi",
          metadata: { fields: Object.keys(input), location: existing.location },
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return navigationWithChildren(prisma, updated.id);
}

export async function deleteNavigation(
  actor: AuthSession,
  id: string,
  confirm: boolean,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findNavigationOrThrow(prisma, id);
  const childCount = await prisma.navigationItem.count({
    where: { parentId: id },
  });

  if (childCount > 0 && !confirm) {
    throw new ApiError(
      409,
      "WEB_CONFIRM_REQUIRED",
      "Konfirmasi diperlukan untuk menghapus item beserta submenu.",
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.navigationItem.delete({ where: { id } });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "NAVIGATION_DELETED",
          module: "website_config",
          entityType: "navigation_item",
          entityId: id,
          description: "Menghapus item navigasi",
          metadata: {
            location: existing.location,
            parentId: existing.parentId,
            groupLabel: existing.groupLabel,
            groupOrder: existing.groupOrder,
            label: existing.label,
            linkType: existing.linkType,
            url: existing.url,
            target: existing.target,
            sortOrder: existing.sortOrder,
            isActive: existing.isActive,
            childCount,
          },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
}

export async function reorderNavigation(
  actor: AuthSession,
  input: NavigationReorderInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const rows = await prisma.navigationItem.findMany({
    where: { location: input.location },
  });

  if (
    rows.length !== input.items.length ||
    new Set(input.items.map((item) => item.id)).size !== input.items.length
  ) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Daftar menu tidak lengkap atau berisi duplikat.",
    );
  }

  const byId = new Map(rows.map((row) => [row.id, row]));
  const proposed = new Map(input.items.map((item) => [item.id, item]));

  for (const item of input.items) {
    if (!byId.has(item.id)) {
      throw new ApiError(422, "VALIDATION_ERROR", "Menu tidak valid.");
    }

    const parentId = item.parentId ?? null;

    if (parentId !== null) {
      const parent = proposed.get(parentId);

      if (!parent || parent.id === item.id || (parent.parentId ?? null) !== null) {
        throw new ApiError(
          422,
          "WEB_NAV_DEPTH",
          "Submenu maksimal dua level.",
        );
      }
    }
  }

  await prisma.$transaction(
    async (tx) => {
      for (const item of input.items) {
        const current = byId.get(item.id);
        const parentId = item.parentId ?? null;
        const parent = parentId ? byId.get(parentId) : null;

        if (!current) continue;

        const group =
          input.location === "HEADER"
            ? { groupLabel: null, groupOrder: 0 }
            : parent
              ? {
                  groupLabel: parent.groupLabel,
                  groupOrder: parent.groupOrder,
                }
              : {
                  groupLabel: current.groupLabel,
                  groupOrder: current.groupOrder,
                };

        await tx.navigationItem.update({
          where: { id: item.id },
          data: {
            parentId,
            sortOrder: item.sortOrder,
            groupLabel: group.groupLabel,
            groupOrder: group.groupOrder,
            updatedBy: actor.user.id,
          },
        });
      }

      await assertNavigationLimits(tx, input.location);
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "NAVIGATION_REORDERED",
          module: "website_config",
          entityType: "navigation_item",
          description: "Menyimpan urutan navigasi",
          metadata: { location: input.location, itemCount: input.items.length },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  const updatedRows = await prisma.navigationItem.findMany({
    where: { location: input.location },
  });

  invalidateSiteCache();
  return buildNavigationTree(updatedRows, true);
}

export async function getFooter(actor: AuthSession) {
  requirePermission(actor, "website_config.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const [settings, rows] = await Promise.all([
    prisma.websiteSettings.findUnique({ where: { id: 1 } }),
    prisma.navigationItem.findMany({ where: { location: "FOOTER" } }),
  ]);

  return toFooter(settings ?? fallbackSettings(), rows, true);
}

export async function updateFooter(
  actor: AuthSession,
  input: FooterUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const settings = await ensureSettings(prisma);
  assertStaleData(input.expectedUpdatedAt, settings.updatedAt);
  const socialLinks = input.socialLinks
    ? normalizeSocialLinks(input.socialLinks)
    : undefined;

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.websiteSettings.updateMany({
        where: { id: 1, updatedAt: settings.updatedAt },
        data: {
          ...(input.footerAbout !== undefined
            ? { footerAbout: input.footerAbout }
            : {}),
          ...(input.footerCopyright !== undefined
            ? { footerCopyright: input.footerCopyright }
            : {}),
          ...(socialLinks !== undefined
            ? { socialLinks: socialLinks as unknown as Prisma.InputJsonValue }
            : {}),
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "WEB_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const row = await tx.websiteSettings.findUniqueOrThrow({ where: { id: 1 } });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "FOOTER_UPDATED",
          module: "website_config",
          entityType: "website_settings",
          entityId: "1",
          description: "Memperbarui teks footer",
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );

      return row;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  const rows = await prisma.navigationItem.findMany({
    where: { location: "FOOTER" },
  });

  invalidateSiteCache();
  return toFooter(updated, rows, true);
}

async function findAnnouncementOrThrow(
  db: typeof prisma | Prisma.TransactionClient,
  id: string,
): Promise<AnnouncementLike> {
  const item = await db.announcementBar.findUnique({ where: { id } });

  if (!item) {
    throw new ApiError(
      404,
      "WEB_ANNOUNCEMENT_NOT_FOUND",
      "Pengumuman tidak ditemukan.",
    );
  }

  return item;
}

function announcementFilter(
  status: AnnouncementListQuery["status"],
  now: Date,
): Prisma.AnnouncementBarWhereInput {
  switch (status) {
    case "active":
      return {
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      };
    case "inactive":
      return { isActive: false };
    case "scheduled":
      return { isActive: true, startsAt: { gt: now } };
    case "expired":
      return { isActive: true, endsAt: { lte: now } };
    default:
      return {};
  }
}

export async function listAnnouncements(
  actor: AuthSession,
  query: AnnouncementListQuery,
) {
  requirePermission(actor, "website_config.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const now = new Date();
  const where = announcementFilter(query.status, now);
  const pagination = getPagination(query);
  const [rows, total] = await prisma.$transaction([
    prisma.announcementBar.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
    }),
    prisma.announcementBar.count({ where }),
  ]);

  return {
    data: rows.map((row) => toAnnouncement(row, now)),
    meta: paginationMeta(pagination.page, pagination.limit, total),
  };
}

function normalizeAnnouncementLink(
  input: {
    linkLabel?: string | null;
    linkUrl?: string | null;
    linkType?: NavigationLinkType | null;
  },
  existing?: AnnouncementLike,
): {
  linkLabel: string | null;
  linkUrl: string | null;
  linkType: NavigationLinkType | null;
} {
  const linkLabel =
    input.linkLabel !== undefined ? input.linkLabel : (existing?.linkLabel ?? null);
  const linkUrl =
    input.linkUrl !== undefined ? input.linkUrl : (existing?.linkUrl ?? null);
  const providedType =
    input.linkType !== undefined ? input.linkType : (existing?.linkType ?? null);

  if (linkLabel === null && linkUrl === null) {
    return { linkLabel: null, linkUrl: null, linkType: null };
  }

  if (!linkLabel || !linkUrl) {
    throw new ApiError(
      422,
      "WEB_ANNOUNCEMENT_LINK_REQUIRED",
      "URL wajib diisi bila label tautan diisi.",
    );
  }

  const linkType =
    (providedType as NavigationLinkType | null) ??
    (linkUrl.startsWith("/") ? "INTERNAL" : "EXTERNAL");

  assertNavigationUrl(linkType, linkUrl);

  return { linkLabel, linkUrl, linkType };
}

function assertAnnouncementPeriod(startsAt: Date, endsAt: Date | null): void {
  if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
    throw new ApiError(
      422,
      "WEB_ANNOUNCEMENT_PERIOD",
      "Waktu selesai harus setelah waktu mulai.",
    );
  }
}

async function assertAnnouncementActiveLimit(
  db: typeof prisma | Prisma.TransactionClient,
  excludeId?: string,
): Promise<void> {
  const count = await db.announcementBar.count({
    where: {
      isActive: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });

  if (count >= 5) {
    throw new ApiError(
      422,
      "WEB_ANNOUNCEMENT_LIMIT",
      "Maksimal 5 pengumuman aktif bersamaan.",
    );
  }
}

export async function createAnnouncement(
  actor: AuthSession,
  input: AnnouncementCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const link = normalizeAnnouncementLink(input);
  const startsAt = input.startsAt ? new Date(input.startsAt) : new Date();
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  assertAnnouncementPeriod(startsAt, endsAt);

  if (input.isActive) {
    await assertAnnouncementActiveLimit(prisma);
  }

  const created = await prisma.$transaction(
    async (tx) => {
      const item = await tx.announcementBar.create({
        data: {
          message: input.message,
          ...link,
          startsAt,
          endsAt,
          isActive: input.isActive,
          sortOrder: input.sortOrder,
          createdBy: actor.user.id,
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "ANNOUNCEMENT_CREATED",
          module: "website_config",
          entityType: "announcement_bar",
          entityId: item.id,
          description: "Membuat pengumuman",
          metadata: { message: item.message },
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return toAnnouncement(created);
}

export async function updateAnnouncement(
  actor: AuthSession,
  id: string,
  input: AnnouncementUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findAnnouncementOrThrow(prisma, id);
  const link = normalizeAnnouncementLink(input, existing);
  const startsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
  const endsAt =
    input.endsAt !== undefined
      ? input.endsAt
        ? new Date(input.endsAt)
        : null
      : existing.endsAt;
  assertAnnouncementPeriod(startsAt, endsAt);

  const isActive = input.isActive ?? existing.isActive;

  if (isActive && !existing.isActive) {
    await assertAnnouncementActiveLimit(prisma, id);
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const item = await tx.announcementBar.update({
        where: { id },
        data: {
          ...(input.message !== undefined ? { message: input.message } : {}),
          ...link,
          startsAt,
          endsAt,
          isActive,
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "ANNOUNCEMENT_UPDATED",
          module: "website_config",
          entityType: "announcement_bar",
          entityId: id,
          description: "Mengubah pengumuman",
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );

      if (isActive && !existing.isActive) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "ANNOUNCEMENT_ACTIVATED",
            module: "website_config",
            entityType: "announcement_bar",
            entityId: id,
            description: "Mengaktifkan pengumuman",
          },
          tx,
        );
      }

      if (!isActive && existing.isActive) {
        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "ANNOUNCEMENT_DEACTIVATED",
            module: "website_config",
            entityType: "announcement_bar",
            entityId: id,
            description: "Menonaktifkan pengumuman",
          },
          tx,
        );
      }

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return toAnnouncement(updated);
}

export async function activateAnnouncement(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findAnnouncementOrThrow(prisma, id);

  if (existing.isActive) {
    return toAnnouncement(existing);
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      await assertAnnouncementActiveLimit(tx, id);
      const item = await tx.announcementBar.update({
        where: { id },
        data: { isActive: true, updatedBy: actor.user.id },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "ANNOUNCEMENT_ACTIVATED",
          module: "website_config",
          entityType: "announcement_bar",
          entityId: id,
          description: "Mengaktifkan pengumuman",
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return toAnnouncement(updated);
}

export async function deactivateAnnouncement(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findAnnouncementOrThrow(prisma, id);

  if (!existing.isActive) {
    return toAnnouncement(existing);
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const item = await tx.announcementBar.update({
        where: { id },
        data: { isActive: false, updatedBy: actor.user.id },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "ANNOUNCEMENT_DEACTIVATED",
          module: "website_config",
          entityType: "announcement_bar",
          entityId: id,
          description: "Menonaktifkan pengumuman",
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return toAnnouncement(updated);
}

export async function deleteAnnouncement(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findAnnouncementOrThrow(prisma, id);

  await prisma.$transaction(
    async (tx) => {
      await tx.announcementBar.delete({ where: { id } });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "ANNOUNCEMENT_DELETED",
          module: "website_config",
          entityType: "announcement_bar",
          entityId: id,
          description: "Menghapus pengumuman",
          metadata: {
            message: existing.message,
            linkLabel: existing.linkLabel,
            linkUrl: existing.linkUrl,
            linkType: existing.linkType,
            startsAt: existing.startsAt.toISOString(),
            endsAt: existing.endsAt?.toISOString() ?? null,
            isActive: existing.isActive,
            sortOrder: existing.sortOrder,
          },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
}

async function findThemeOrThrow(
  db: typeof prisma | Prisma.TransactionClient,
  id: string,
): Promise<SeasonalThemeLike> {
  const item = await db.seasonalTheme.findUnique({ where: { id } });

  if (!item) {
    throw new ApiError(404, "WEB_THEME_NOT_FOUND", "Tema tidak ditemukan.");
  }

  return item;
}

function assertThemePeriod(
  startsAt: Date | null,
  endsAt: Date | null,
  isEnabled: boolean,
): void {
  if (isEnabled && (!startsAt || !endsAt)) {
    throw new ApiError(
      422,
      "WEB_THEME_PERIOD",
      "Periode tema wajib diisi untuk tema terjadwal.",
    );
  }

  if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
    throw new ApiError(
      422,
      "WEB_THEME_PERIOD",
      "Periode tema tidak valid.",
    );
  }
}

function assertThemeContrast(primaryColor: string): void {
  if (!hasSufficientContrast(primaryColor)) {
    throw new ApiError(
      422,
      "WEB_THEME_CONTRAST",
      "Warna primary tidak memenuhi kontras minimum.",
    );
  }
}

async function assertThemeOverlap(
  db: typeof prisma | Prisma.TransactionClient,
  id: string | undefined,
  startsAt: Date | null,
  endsAt: Date | null,
  isEnabled: boolean,
): Promise<void> {
  if (!isEnabled || !startsAt || !endsAt) {
    return;
  }

  const overlap = await db.seasonalTheme.findFirst({
    where: {
      isEnabled: true,
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });

  if (overlap) {
    throw new ApiError(
      409,
      "WEB_THEME_OVERLAP",
      "Periode bertabrakan dengan tema lain.",
    );
  }
}

function isUniqueConstraint(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function isExclusionViolation(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2004") ||
    (error instanceof Error &&
      (error.message.includes("23P01") ||
        error.message.toLowerCase().includes("exclusion")))
  );
}

export async function listThemes(actor: AuthSession) {
  requirePermission(actor, "website_config.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const rows = await prisma.seasonalTheme.findMany({
    orderBy: [{ createdAt: "desc" }],
  });
  const effectiveId = resolveEffectiveThemeId(rows);

  return rows.map((row) => toTheme(row, effectiveId));
}

export async function createTheme(
  actor: AuthSession,
  input: ThemeCreateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  assertThemePeriod(startsAt, endsAt, input.isEnabled);
  assertThemeContrast(input.primaryColor);

  const owner = await prisma.seasonalTheme.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });

  if (owner) {
    throw new ApiError(422, "VALIDATION_ERROR", "Slug tema tidak valid atau sudah dipakai.");
  }

  await assertThemeOverlap(prisma, undefined, startsAt, endsAt, input.isEnabled);

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        const item = await tx.seasonalTheme.create({
          data: {
            name: input.name,
            slug: input.slug,
            description: input.description ?? null,
            primaryColor: input.primaryColor,
            accentColor: input.accentColor,
            surfaceColor: input.surfaceColor,
            startsAt,
            endsAt,
            isEnabled: input.isEnabled,
            createdBy: actor.user.id,
            updatedBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "THEME_CREATED",
            module: "website_config",
            entityType: "seasonal_theme",
            entityId: item.id,
            description: "Membuat tema musiman",
            metadata: { slug: item.slug },
          },
          tx,
        );

        if (item.isEnabled) {
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "THEME_SCHEDULED",
              module: "website_config",
              entityType: "seasonal_theme",
              entityId: item.id,
              description: "Menjadwalkan tema musiman",
              metadata: {
                startsAt: item.startsAt?.toISOString() ?? null,
                endsAt: item.endsAt?.toISOString() ?? null,
              },
            },
            tx,
          );
        }

        return item;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    const all = await prisma.seasonalTheme.findMany();
    invalidateSiteCache();
    return toTheme(created, resolveEffectiveThemeId(all));
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(422, "VALIDATION_ERROR", "Slug tema tidak valid atau sudah dipakai.");
    }

    if (isExclusionViolation(error)) {
      throw new ApiError(
        409,
        "WEB_THEME_OVERLAP",
        "Periode bertabrakan dengan tema lain.",
      );
    }

    throw error;
  }
}

export async function updateTheme(
  actor: AuthSession,
  id: string,
  input: ThemeUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findThemeOrThrow(prisma, id);
  const startsAt =
    input.startsAt !== undefined
      ? input.startsAt
        ? new Date(input.startsAt)
        : null
      : existing.startsAt;
  const endsAt =
    input.endsAt !== undefined
      ? input.endsAt
        ? new Date(input.endsAt)
        : null
      : existing.endsAt;
  const isEnabled = input.isEnabled ?? existing.isEnabled;
  assertThemePeriod(startsAt, endsAt, isEnabled);

  if (input.primaryColor !== undefined) {
    assertThemeContrast(input.primaryColor);
  }

  if (input.slug !== undefined && input.slug !== existing.slug) {
    const owner = await prisma.seasonalTheme.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });

    if (owner) {
      throw new ApiError(422, "VALIDATION_ERROR", "Slug tema tidak valid atau sudah dipakai.");
    }
  }

  await assertThemeOverlap(prisma, id, startsAt, endsAt, isEnabled);

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        const item = await tx.seasonalTheme.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.primaryColor !== undefined
              ? { primaryColor: input.primaryColor }
              : {}),
            ...(input.accentColor !== undefined
              ? { accentColor: input.accentColor }
              : {}),
            ...(input.surfaceColor !== undefined
              ? { surfaceColor: input.surfaceColor }
              : {}),
            startsAt,
            endsAt,
            isEnabled,
            updatedBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "THEME_UPDATED",
            module: "website_config",
            entityType: "seasonal_theme",
            entityId: id,
            description: "Mengubah tema musiman",
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );

        if (isEnabled) {
          await recordAudit(
            {
              requestId,
              actor: actorContext(actor),
              action: "THEME_SCHEDULED",
              module: "website_config",
              entityType: "seasonal_theme",
              entityId: id,
              description: "Memperbarui jadwal tema musiman",
              metadata: {
                startsAt: startsAt?.toISOString() ?? null,
                endsAt: endsAt?.toISOString() ?? null,
              },
            },
            tx,
          );
        }

        return item;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    const all = await prisma.seasonalTheme.findMany();
    invalidateSiteCache();
    return toTheme(updated, resolveEffectiveThemeId(all));
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(422, "VALIDATION_ERROR", "Slug tema tidak valid atau sudah dipakai.");
    }

    if (isExclusionViolation(error)) {
      throw new ApiError(
        409,
        "WEB_THEME_OVERLAP",
        "Periode bertabrakan dengan tema lain.",
      );
    }

    throw error;
  }
}

export async function activateTheme(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  await findThemeOrThrow(prisma, id);

  let updated;

  try {
    updated = await prisma.$transaction(
      async (tx) => {
        await tx.seasonalTheme.updateMany({
          where: { forceActive: true },
          data: { forceActive: false, activatedAt: null, activatedBy: null },
        });

        const item = await tx.seasonalTheme.update({
          where: { id },
          data: {
            forceActive: true,
            activatedAt: new Date(),
            activatedBy: actor.user.id,
            updatedBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "THEME_ACTIVATED",
            module: "website_config",
            entityType: "seasonal_theme",
            entityId: id,
            description: "Mengaktifkan tema musiman secara manual",
            metadata: { slug: item.slug },
          },
          tx,
        );

        return item;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    if (isUniqueConstraint(error)) {
      throw new ApiError(
        409,
        "WEB_THEME_ACTIVE",
        "Tema manual lain sedang diaktifkan bersamaan.",
      );
    }

    throw error;
  }

  invalidateSiteCache();
  return toTheme(updated, updated.id);
}

export async function deactivateTheme(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findThemeOrThrow(prisma, id);

  if (!existing.forceActive) {
    const all = await prisma.seasonalTheme.findMany();
    return toTheme(existing, resolveEffectiveThemeId(all));
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      const item = await tx.seasonalTheme.update({
        where: { id },
        data: {
          forceActive: false,
          activatedAt: null,
          activatedBy: null,
          updatedBy: actor.user.id,
        },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "THEME_DEACTIVATED",
          module: "website_config",
          entityType: "seasonal_theme",
          entityId: id,
          description: "Menonaktifkan tema musiman manual",
          metadata: { slug: item.slug },
        },
        tx,
      );

      return item;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  const all = await prisma.seasonalTheme.findMany();
  invalidateSiteCache();
  return toTheme(updated, resolveEffectiveThemeId(all));
}

export async function deleteTheme(
  actor: AuthSession,
  id: string,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);

  const existing = await findThemeOrThrow(prisma, id);

  if (existing.forceActive) {
    throw new ApiError(
      409,
      "WEB_THEME_ACTIVE",
      "Tema sedang aktif; nonaktifkan sebelum menghapus.",
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.seasonalTheme.delete({ where: { id } });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "THEME_DELETED",
          module: "website_config",
          entityType: "seasonal_theme",
          entityId: id,
          description: "Menghapus tema musiman",
          metadata: {
            slug: existing.slug,
            name: existing.name,
            description: existing.description,
            primaryColor: existing.primaryColor,
            accentColor: existing.accentColor,
            surfaceColor: existing.surfaceColor,
            heroImageUrl: existing.heroImageUrl,
            heroAltText: existing.heroAltText,
            startsAt: existing.startsAt?.toISOString() ?? null,
            endsAt: existing.endsAt?.toISOString() ?? null,
            isEnabled: existing.isEnabled,
          },
        },
        tx,
      );
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
}

function assertUploadFile(
  file: File,
  maxSize: number,
  allowed: string[],
): void {
  if (file.size === 0) {
    throw new ApiError(422, "UPLOAD_EMPTY", "Berkas kosong.");
  }

  if (file.size > maxSize) {
    throw new ApiError(
      422,
      "UPLOAD_TOO_LARGE",
      `Ukuran gambar maksimal ${Math.floor(maxSize / 1_048_576)} MB.`,
    );
  }

  if (!allowed.includes(file.type)) {
    throw new ApiError(
      422,
      "UPLOAD_TYPE_NOT_ALLOWED",
      "Tipe gambar tidak didukung.",
    );
  }
}

export async function uploadThemeHero(
  actor: AuthSession,
  id: string,
  file: File,
  input: ThemeHeroFormInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "upload", UPLOAD_LIMIT, 3_600);
  await findThemeOrThrow(prisma, id);
  assertUploadFile(file, MAX_IMAGE_SIZE_BYTES, [
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);

  const buffer = Buffer.from(await file.arrayBuffer());
  assertImageMagicBytes(buffer, file.type);
  const uploaded = await uploadPublicImage(buffer, "public/website/themes");
  const ratio = uploaded.width / uploaded.height;

  if (ratio < COVER_MIN_RATIO || ratio > COVER_MAX_RATIO) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Gambar hero harus 16:9.",
    );
  }

  if (
    uploaded.width < 1_600 ||
    uploaded.width > 3_840 ||
    uploaded.height < 900 ||
    uploaded.height > 2_160
  ) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_DIMENSION_INVALID",
      "Dimensi gambar hero tidak valid.",
    );
  }

  try {
    const updated = await prisma.$transaction(
      async (tx) => {
        const item = await tx.seasonalTheme.update({
          where: { id },
          data: {
            heroImageUrl: uploaded.secureUrl,
            heroAltText: input.altText,
            updatedBy: actor.user.id,
          },
        });

        await recordAudit(
          {
            requestId,
            actor: actorContext(actor),
            action: "THEME_UPDATED",
            module: "website_config",
            entityType: "seasonal_theme",
            entityId: id,
            description: "Mengunggah gambar hero tema",
            metadata: {
              width: uploaded.width,
              height: uploaded.height,
            },
          },
          tx,
        );

        return item;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    invalidateSiteCache();
    return {
      heroImageUrl: updated.heroImageUrl,
      heroAltText: updated.heroAltText,
    };
  } catch (error) {
    await deletePublicImage(uploaded.publicId);
    throw error;
  }
}

export async function getWebsiteSettings(actor: AuthSession) {
  requirePermission(actor, "website_config.read");
  await enforceActorRateLimit(actor, "read", READ_LIMIT, 60);

  const settings = await prisma.websiteSettings.findUnique({ where: { id: 1 } });
  return toWebsiteSettings(settings ?? fallbackSettings());
}

export async function updateWebsiteSettings(
  actor: AuthSession,
  input: SettingsUpdateInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "mutation", MUTATION_LIMIT, 60);
  assertMetaLength(input);

  const settings = await ensureSettings(prisma);
  assertStaleData(input.expectedUpdatedAt, settings.updatedAt);
  const socialLinks = input.socialLinks
    ? normalizeSocialLinks(input.socialLinks)
    : undefined;

  const updated = await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.websiteSettings.updateMany({
        where: { id: 1, updatedAt: settings.updatedAt },
        data: {
          ...(input.churchName !== undefined ? { churchName: input.churchName } : {}),
          ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.whatsapp !== undefined ? { whatsapp: input.whatsapp } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.mapUrl !== undefined ? { mapUrl: input.mapUrl } : {}),
          ...(socialLinks !== undefined
            ? { socialLinks: socialLinks as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.footerAbout !== undefined
            ? { footerAbout: input.footerAbout }
            : {}),
          ...(input.footerCopyright !== undefined
            ? { footerCopyright: input.footerCopyright }
            : {}),
          ...(input.metaTitle !== undefined ? { metaTitle: input.metaTitle } : {}),
          ...(input.metaDescription !== undefined
            ? { metaDescription: input.metaDescription }
            : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          updatedBy: actor.user.id,
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        throw new ApiError(
          409,
          "WEB_STALE_DATA",
          "Data sudah diubah pengguna lain. Muat ulang halaman.",
        );
      }

      const row = await tx.websiteSettings.findUniqueOrThrow({ where: { id: 1 } });
      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action: "WEBSITE_SETTINGS_UPDATED",
          module: "website_config",
          entityType: "website_settings",
          entityId: "1",
          description: "Memperbarui pengaturan website",
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );

      return row;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return toWebsiteSettings(updated);
}

async function saveSettingsImage(
  actor: AuthSession,
  folder: string,
  action:
    | "WEBSITE_LOGO_UPDATED"
    | "WEBSITE_FAVICON_UPDATED"
    | "WEBSITE_OG_IMAGE_UPDATED",
  data: { logoUrl?: string; logoAltText?: string; faviconUrl?: string; ogImageUrl?: string },
  requestId?: string | null,
) {
  await ensureSettings(prisma);
  const updated = await prisma.$transaction(
    async (tx) => {
      const row = await tx.websiteSettings.update({
        where: { id: 1 },
        data: { ...data, updatedBy: actor.user.id },
      });

      await recordAudit(
        {
          requestId,
          actor: actorContext(actor),
          action,
          module: "website_config",
          entityType: "website_settings",
          entityId: "1",
          description: "Memperbarui gambar pengaturan website",
          metadata: { folder },
        },
        tx,
      );

      return row;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  invalidateSiteCache();
  return updated;
}

export async function uploadWebsiteLogo(
  actor: AuthSession,
  file: File,
  input: LogoUploadFormInput,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "upload", UPLOAD_LIMIT, 3_600);
  assertUploadFile(file, MAX_IMAGE_SIZE_BYTES, [
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);

  const buffer = Buffer.from(await file.arrayBuffer());
  assertImageMagicBytes(buffer, file.type);
  const uploaded = await uploadPublicImage(buffer, "public/website/settings");

  if (uploaded.width < 200 || uploaded.height < 200) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_DIMENSION_INVALID",
      "Logo minimal 200×200 piksel.",
    );
  }

  try {
    const updated = await saveSettingsImage(
      actor,
      "public/website/settings",
      "WEBSITE_LOGO_UPDATED",
      {
        logoUrl: uploaded.secureUrl,
        logoAltText: input.altText,
      },
      requestId,
    );

    return { logoUrl: updated.logoUrl, logoAltText: updated.logoAltText };
  } catch (error) {
    await deletePublicImage(uploaded.publicId);
    throw error;
  }
}

export async function uploadWebsiteFavicon(
  actor: AuthSession,
  file: File,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "upload", UPLOAD_LIMIT, 3_600);
  assertUploadFile(file, MAX_FAVICON_SIZE_BYTES, ["image/png"]);

  const buffer = Buffer.from(await file.arrayBuffer());
  assertImageMagicBytes(buffer, file.type);
  const uploaded = await uploadPublicImage(buffer, "public/website/settings");

  if (uploaded.width !== 512 || uploaded.height !== 512) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_DIMENSION_INVALID",
      "Favicon harus PNG 512×512.",
    );
  }

  try {
    const updated = await saveSettingsImage(
      actor,
      "public/website/settings",
      "WEBSITE_FAVICON_UPDATED",
      { faviconUrl: uploaded.secureUrl },
      requestId,
    );

    return { faviconUrl: updated.faviconUrl };
  } catch (error) {
    await deletePublicImage(uploaded.publicId);
    throw error;
  }
}

export async function uploadWebsiteOgImage(
  actor: AuthSession,
  file: File,
  requestId?: string | null,
) {
  requirePermission(actor, "website_config.manage");
  await enforceActorRateLimit(actor, "upload", UPLOAD_LIMIT, 3_600);
  assertUploadFile(file, MAX_IMAGE_SIZE_BYTES, [
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);

  const buffer = Buffer.from(await file.arrayBuffer());
  assertImageMagicBytes(buffer, file.type);
  const uploaded = await uploadPublicImage(buffer, "public/website/settings");
  const ratio = uploaded.width / uploaded.height;

  if (ratio < OG_MIN_RATIO || ratio > OG_MAX_RATIO) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_ASPECT_INVALID",
      "Gambar OG harus 16:9.",
    );
  }

  if (
    uploaded.width < 1_200 ||
    uploaded.width > 2_400 ||
    uploaded.height < 630 ||
    uploaded.height > 1_260
  ) {
    await deletePublicImage(uploaded.publicId);
    throw new ApiError(
      422,
      "UPLOAD_IMAGE_DIMENSION_INVALID",
      "Dimensi gambar OG tidak valid.",
    );
  }

  try {
    const updated = await saveSettingsImage(
      actor,
      "public/website/settings",
      "WEBSITE_OG_IMAGE_UPDATED",
      { ogImageUrl: uploaded.secureUrl },
      requestId,
    );

    return { ogImageUrl: updated.ogImageUrl };
  } catch (error) {
    await deletePublicImage(uploaded.publicId);
    throw error;
  }
}

async function loadPublicSiteConfig() {
  "use cache";
  cacheLife({ stale: 600, revalidate: 300, expire: 3_600 });
  for (const tag of PUBLIC_CACHE_TAGS) {
    cacheTag(tag);
  }

  const now = new Date();
  const [settings, navigation, announcements, themes] = await Promise.all([
    prisma.websiteSettings.findUnique({ where: { id: 1 } }),
    prisma.navigationItem.findMany({ where: { isActive: true } }),
    prisma.announcementBar.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: 5,
    }),
    prisma.seasonalTheme.findMany(),
  ]);

  return toPublicSiteConfig({
    settings: settings ?? fallbackSettings(now),
    navigation,
    announcements: announcements.filter((item) => isAnnouncementPublic(item, now)),
    themes,
    now,
  });
}

export async function readPublicSiteConfig() {
  return loadPublicSiteConfig();
}

export async function getPublicSiteConfig(ip: string | null) {
  await enforcePublicRateLimit(ip);
  return readPublicSiteConfig();
}
