import type {
  AnnouncementStatus,
  NavigationLinkType,
  NavigationLocation,
  NavigationTarget,
  SocialPlatform,
} from "./schemas";
import {
  effectiveAnnouncementStatus,
  replaceCopyrightYear,
  resolveEffectiveThemeId,
} from "./utils";

export type NavigationItemLike = {
  id: string;
  location: NavigationLocation | string;
  parentId: string | null;
  groupLabel: string | null;
  groupOrder: number;
  label: string;
  linkType: NavigationLinkType | string;
  url: string;
  target: NavigationTarget | string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type AnnouncementLike = {
  id: string;
  message: string;
  linkLabel: string | null;
  linkUrl: string | null;
  linkType: NavigationLinkType | string | null;
  startsAt: Date;
  endsAt: Date | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

export type SeasonalThemeLike = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  primaryColor: string;
  accentColor: string;
  surfaceColor: string;
  heroImageUrl: string | null;
  heroAltText: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
  isEnabled: boolean;
  forceActive: boolean;
  activatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type WebsiteSettingsLike = {
  id: number;
  churchName: string;
  tagline: string | null;
  description: string | null;
  logoUrl: string | null;
  logoAltText: string | null;
  faviconUrl: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  mapUrl: string | null;
  socialLinks: unknown;
  footerAbout: string | null;
  footerCopyright: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogImageUrl: string | null;
  timezone: string;
  updatedAt: Date;
};

export type SocialLink = {
  platform: SocialPlatform;
  url: string;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function sortByOrder<T extends { sortOrder: number; createdAt: Date }>(
  rows: T[],
): T[] {
  return [...rows].sort(
    (left, right) =>
      left.sortOrder - right.sortOrder ||
      left.createdAt.getTime() - right.createdAt.getTime(),
  );
}

export function parseSocialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const candidate = item as { platform?: unknown; url?: unknown };

    if (typeof candidate.platform !== "string" || typeof candidate.url !== "string") {
      return [];
    }

    return [{ platform: candidate.platform as SocialPlatform, url: candidate.url }];
  });
}

export function toNavigationItem(item: NavigationItemLike) {
  return {
    id: item.id,
    location: item.location,
    parentId: item.parentId,
    groupLabel: item.groupLabel,
    groupOrder: item.groupOrder,
    label: item.label,
    linkType: item.linkType,
    url: item.url,
    target: item.target,
    sortOrder: item.sortOrder,
    isActive: item.isActive,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function buildNavigationTree(
  rows: NavigationItemLike[],
  includeInactive = true,
) {
  const visible = includeInactive ? rows : rows.filter((row) => row.isActive);
  const roots = sortByOrder(
    visible.filter((row) => row.parentId === null),
  );

  return roots.map((root) => ({
    ...toNavigationItem(root),
    children: sortByOrder(
      visible.filter((row) => row.parentId === root.id),
    ).map(toNavigationItem),
  }));
}

export function toAnnouncement(item: AnnouncementLike, now = new Date()) {
  return {
    id: item.id,
    message: item.message,
    linkLabel: item.linkLabel,
    linkUrl: item.linkUrl,
    linkType: item.linkType,
    startsAt: item.startsAt.toISOString(),
    endsAt: iso(item.endsAt),
    isActive: item.isActive,
    sortOrder: item.sortOrder,
    effectiveStatus: effectiveAnnouncementStatus(item, now) as AnnouncementStatus,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function toTheme(
  item: SeasonalThemeLike,
  effectiveId: string | null,
) {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    description: item.description,
    primaryColor: item.primaryColor,
    accentColor: item.accentColor,
    surfaceColor: item.surfaceColor,
    heroImageUrl: item.heroImageUrl,
    heroAltText: item.heroAltText,
    startsAt: iso(item.startsAt),
    endsAt: iso(item.endsAt),
    isEnabled: item.isEnabled,
    forceActive: item.forceActive,
    activatedAt: iso(item.activatedAt),
    effective: item.id === effectiveId,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function toThemePublic(item: SeasonalThemeLike) {
  return {
    slug: item.slug,
    primaryColor: item.primaryColor,
    accentColor: item.accentColor,
    surfaceColor: item.surfaceColor,
    heroImageUrl: item.heroImageUrl,
    heroAltText: item.heroAltText,
  };
}

export function toWebsiteSettings(item: WebsiteSettingsLike) {
  return {
    churchName: item.churchName,
    tagline: item.tagline,
    description: item.description,
    logoUrl: item.logoUrl,
    logoAltText: item.logoAltText,
    faviconUrl: item.faviconUrl,
    address: item.address,
    phone: item.phone,
    whatsapp: item.whatsapp,
    email: item.email,
    mapUrl: item.mapUrl,
    socialLinks: parseSocialLinks(item.socialLinks),
    footerAbout: item.footerAbout,
    footerCopyright: item.footerCopyright,
    metaTitle: item.metaTitle,
    metaDescription: item.metaDescription,
    ogImageUrl: item.ogImageUrl,
    timezone: item.timezone,
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function toFooterGroups(
  rows: NavigationItemLike[],
  includeInactive = true,
) {
  const visible = includeInactive ? rows : rows.filter((row) => row.isActive);
  const groups = sortByOrder(
    visible.filter((row) => row.parentId === null && row.groupLabel !== null),
  );

  return groups.map((group) => ({
    label: group.groupLabel ?? "",
    order: group.groupOrder,
    links: sortByOrder(
      visible.filter((row) => row.parentId === group.id),
    ).map((link) => ({
      id: link.id,
      label: link.label,
      url: link.url,
      target: link.target,
      isActive: link.isActive,
    })),
  })).filter((group) => includeInactive || group.links.length > 0);
}

export function toFooter(
  settings: WebsiteSettingsLike,
  rows: NavigationItemLike[],
  includeInactive = true,
) {
  return {
    footerAbout: settings.footerAbout,
    footerCopyright: settings.footerCopyright,
    socialLinks: parseSocialLinks(settings.socialLinks),
    groups: toFooterGroups(rows, includeInactive),
  };
}

export function toPublicSettings(
  settings: WebsiteSettingsLike,
  theme: SeasonalThemeLike | null,
  now = new Date(),
) {
  return {
    churchName: settings.churchName,
    tagline: settings.tagline,
    description: settings.description,
    logoUrl: settings.logoUrl,
    logoAltText: settings.logoAltText,
    faviconUrl: settings.faviconUrl,
    address: settings.address,
    phone: settings.phone,
    whatsapp: settings.whatsapp,
    email: settings.email,
    mapUrl: settings.mapUrl,
    socialLinks: parseSocialLinks(settings.socialLinks),
    footerAbout: settings.footerAbout,
    footerCopyright: replaceCopyrightYear(settings.footerCopyright, now),
    seo: {
      title: settings.metaTitle ?? settings.churchName,
      description:
        settings.metaDescription ?? settings.tagline ?? settings.description,
      ogImage:
        settings.ogImageUrl ?? theme?.heroImageUrl ?? settings.logoUrl,
    },
  };
}

export function toPublicNavigation(rows: NavigationItemLike[]) {
  const header = buildNavigationTree(rows.filter((row) => row.location === "HEADER"))
    .map(function toPublicHeader(item): {
      id: string;
      label: string;
      url: string;
      target: string;
      children: Array<{
        id: string;
        label: string;
        url: string;
        target: string;
      }>;
    } {
      return {
        id: item.id,
        label: item.label,
        url: item.url,
        target: item.target,
        children: item.children.map((child) => ({
          id: child.id,
          label: child.label,
          url: child.url,
          target: child.target,
        })),
      };
    });
  const footer = toFooterGroups(
    rows.filter((row) => row.location === "FOOTER"),
    false,
  ).map((group) => ({
    label: group.label,
    order: group.order,
    links: group.links.map((link) => ({
      id: link.id,
      label: link.label,
      url: link.url,
      target: link.target,
    })),
  }));

  return { header, footer };
}

export function toPublicAnnouncement(item: AnnouncementLike) {
  return {
    id: item.id,
    message: item.message,
    linkLabel: item.linkLabel,
    linkUrl: item.linkUrl,
    linkType: item.linkType,
  };
}

export function toPublicSiteConfig(input: {
  settings: WebsiteSettingsLike;
  navigation: NavigationItemLike[];
  announcements: AnnouncementLike[];
  themes: SeasonalThemeLike[];
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const effectiveId = resolveEffectiveThemeId(input.themes, now);
  const theme = input.themes.find((item) => item.id === effectiveId) ?? null;

  return {
    settings: toPublicSettings(input.settings, theme, now),
    navigation: toPublicNavigation(input.navigation),
    announcements: input.announcements.map(toPublicAnnouncement),
    theme: theme ? toThemePublic(theme) : null,
    generatedAt: now.toISOString(),
  };
}
