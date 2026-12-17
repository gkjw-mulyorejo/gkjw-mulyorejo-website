import type {
  ContentRevisionAction,
  ContentStatus,
  ContentType,
} from "./schemas";
import { renderContentMarkdown } from "./rich-text";

export type ContentUserLike = { id: string; fullName: string };

export type ContentCategoryLike = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

export type ContentTagLike = {
  id: string;
  name: string;
  slug: string;
};

export type ContentEventLike = {
  id: string;
  title: string;
  status: string;
  firstScheduleDate: Date | null;
};

export type ContentMediaLike = {
  id: string;
  contentId: string;
  isCover: boolean;
  storageKey: string;
  publicId: string | null;
  url: string;
  altText: string;
  caption: string | null;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  aspectRatio: { toString(): string } | number;
  sortOrder: number;
  consentConfirmed: boolean;
  deletedAt: Date | null;
  createdAt: Date;
};

export type ContentLike = {
  id: string;
  type: ContentType;
  categoryId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  status: ContentStatus;
  eventId: string | null;
  isFeatured: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  scheduledAt: Date | null;
  publishedAt: Date | null;
  archivedAt: Date | null;
  archiveReason: string | null;
  publishedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  category: ContentCategoryLike;
  event?: ContentEventLike | null;
  tagAssignments: Array<{ tag: ContentTagLike }>;
  media: ContentMediaLike[];
  createdByUser?: ContentUserLike | null;
  updatedByUser?: ContentUserLike | null;
  publishedByUser?: ContentUserLike | null;
  revisions?: Array<{ revisionNumber: number }>;
};

export type ContentRevisionLike = {
  id: string;
  revisionNumber: number;
  action: ContentRevisionAction;
  snapshot: unknown;
  createdAt: Date;
  changedByUser: ContentUserLike | null;
};

export type ContentSnapshot = {
  type: ContentType;
  categoryId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  eventId: string | null;
  tagIds: string[];
  coverMediaId: string | null;
  mediaIds: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  isFeatured: boolean;
  status: ContentStatus;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function user(value: ContentUserLike | null | undefined) {
  return value ? { id: value.id, fullName: value.fullName } : null;
}

function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

export function activeMedia(content: Pick<ContentLike, "media">): ContentMediaLike[] {
  return content.media
    .filter((item) => item.deletedAt === null)
    .sort((left, right) => left.sortOrder - right.sortOrder);
}

export function coverMedia(content: Pick<ContentLike, "media">): ContentMediaLike | null {
  return activeMedia(content).find((item) => item.isCover) ?? null;
}

export function resolveContentSeo(
  content: Pick<
    ContentLike,
    "title" | "excerpt" | "metaTitle" | "metaDescription" | "ogTitle" | "ogDescription" | "ogImageUrl" | "media"
  >,
) {
  const metaTitle = content.metaTitle ?? truncate(content.title, 60);
  const metaDescription =
    content.metaDescription ?? truncate(content.excerpt ?? "", 160);
  const ogTitle = content.ogTitle ?? metaTitle;
  const ogDescription = content.ogDescription ?? metaDescription;
  const ogImageUrl = content.ogImageUrl ?? coverMedia(content)?.url ?? null;

  return { metaTitle, metaDescription, ogTitle, ogDescription, ogImageUrl };
}

export function toContentSnapshot(content: ContentLike): ContentSnapshot {
  const active = activeMedia(content);

  return {
    type: content.type,
    categoryId: content.categoryId,
    title: content.title,
    slug: content.slug,
    excerpt: content.excerpt,
    body: content.body,
    eventId: content.eventId,
    tagIds: content.tagAssignments.map((assignment) => assignment.tag.id),
    coverMediaId: active.find((item) => item.isCover)?.id ?? null,
    mediaIds: active.map((item) => item.id),
    metaTitle: content.metaTitle,
    metaDescription: content.metaDescription,
    ogTitle: content.ogTitle,
    ogDescription: content.ogDescription,
    ogImageUrl: content.ogImageUrl,
    isFeatured: content.isFeatured,
    status: content.status,
  };
}

export function parseContentSnapshot(value: unknown): ContentSnapshot {
  const candidate = value as Partial<ContentSnapshot> | null;

  if (
    !candidate ||
    !["NEWS", "ANNOUNCEMENT", "DEVOTIONAL", "PAGE"].includes(
      candidate.type ?? "",
    ) ||
    typeof candidate.categoryId !== "string" ||
    typeof candidate.title !== "string" ||
    typeof candidate.slug !== "string" ||
    typeof candidate.body !== "string" ||
    !["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"].includes(
      candidate.status ?? "",
    ) ||
    !Array.isArray(candidate.tagIds) ||
    !Array.isArray(candidate.mediaIds)
  ) {
    throw new Error("Snapshot revisi konten tidak valid.");
  }

  return {
    type: candidate.type as ContentType,
    categoryId: candidate.categoryId,
    title: candidate.title,
    slug: candidate.slug,
    excerpt: candidate.excerpt ?? null,
    body: candidate.body,
    eventId: candidate.eventId ?? null,
    tagIds: candidate.tagIds.filter((item): item is string => typeof item === "string"),
    coverMediaId: candidate.coverMediaId ?? null,
    mediaIds: candidate.mediaIds.filter((item): item is string => typeof item === "string"),
    metaTitle: candidate.metaTitle ?? null,
    metaDescription: candidate.metaDescription ?? null,
    ogTitle: candidate.ogTitle ?? null,
    ogDescription: candidate.ogDescription ?? null,
    ogImageUrl: candidate.ogImageUrl ?? null,
    isFeatured: candidate.isFeatured === true,
    status: candidate.status as ContentStatus,
  };
}

export function toContentMedia(media: ContentMediaLike) {
  return {
    id: media.id,
    isCover: media.isCover,
    url: media.url,
    altText: media.altText,
    caption: media.caption,
    mimeType: media.mimeType,
    sizeBytes: media.sizeBytes,
    width: media.width,
    height: media.height,
    aspectRatio: Number(media.aspectRatio),
    sortOrder: media.sortOrder,
    createdAt: media.createdAt.toISOString(),
  };
}

export function toContentCategory(
  category: ContentCategoryLike,
  counts: { contentCount: number; publishedCount: number },
) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description ?? null,
    sortOrder: category.sortOrder ?? 0,
    isActive: category.isActive ?? true,
    contentCount: counts.contentCount,
    publishedCount: counts.publishedCount,
  };
}

export function toContentTag(
  tag: ContentTagLike & { createdAt?: Date },
  usageCount: number,
) {
  return {
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
    usageCount,
    ...(tag.createdAt ? { createdAt: tag.createdAt.toISOString() } : {}),
  };
}

export function toContentSummary(content: ContentLike) {
  const cover = coverMedia(content);

  return {
    id: content.id,
    type: content.type,
    status: content.status,
    title: content.title,
    slug: content.slug,
    category: {
      id: content.category.id,
      name: content.category.name,
      slug: content.category.slug,
    },
    cover: cover
      ? {
          id: cover.id,
          url: cover.url,
          altText: cover.altText,
        }
      : null,
    isFeatured: content.isFeatured,
    publishedAt: iso(content.publishedAt),
    updatedAt: content.updatedAt.toISOString(),
  };
}

export function toContentDetail(content: ContentLike) {
  const active = activeMedia(content);
  const cover = active.find((item) => item.isCover) ?? null;
  const event = content.event
    ? {
        id: content.event.id,
        title: content.event.title,
        startAt: iso(content.event.firstScheduleDate),
      }
    : null;

  return {
    id: content.id,
    type: content.type,
    status: content.status,
    title: content.title,
    slug: content.slug,
    excerpt: content.excerpt,
    body: content.body,
    html: renderContentMarkdown(content.body),
    category: {
      id: content.category.id,
      name: content.category.name,
      slug: content.category.slug,
    },
    tags: content.tagAssignments.map((assignment) => ({
      id: assignment.tag.id,
      name: assignment.tag.name,
      slug: assignment.tag.slug,
    })),
    event,
    isFeatured: content.isFeatured,
    cover: cover ? toContentMedia(cover) : null,
    media: active.map(toContentMedia),
    seo: {
      metaTitle: content.metaTitle,
      metaDescription: content.metaDescription,
      ogTitle: content.ogTitle,
      ogDescription: content.ogDescription,
      ogImageUrl: content.ogImageUrl,
    },
    scheduledAt: iso(content.scheduledAt),
    publishedAt: iso(content.publishedAt),
    archivedAt: iso(content.archivedAt),
    archiveReason: content.archiveReason,
    publishedBy: user(content.publishedByUser),
    createdBy: user(content.createdByUser),
    updatedBy: user(content.updatedByUser),
    revisionNumber: content.revisions?.[0]?.revisionNumber ?? 0,
    createdAt: content.createdAt.toISOString(),
    updatedAt: content.updatedAt.toISOString(),
  };
}

export function toContentRevisionSummary(revision: ContentRevisionLike) {
  return {
    id: revision.id,
    revisionNumber: revision.revisionNumber,
    action: revision.action,
    changedBy: user(revision.changedByUser),
    createdAt: revision.createdAt.toISOString(),
  };
}

export function toContentRevisionDetail(revision: ContentRevisionLike) {
  return {
    ...toContentRevisionSummary(revision),
    snapshot: revision.snapshot,
  };
}

export function toPublicContentItem(content: ContentLike) {
  const cover = coverMedia(content);

  return {
    id: content.id,
    title: content.title,
    slug: content.slug,
    excerpt: content.excerpt,
    type: content.type,
    category: {
      name: content.category.name,
      slug: content.category.slug,
    },
    cover: cover
      ? {
          url: cover.url,
          altText: cover.altText,
        }
      : null,
    publishedAt: iso(content.publishedAt),
  };
}

export function toPublicContentDetail(content: ContentLike) {
  const active = activeMedia(content);
  const cover = active.find((item) => item.isCover) ?? null;
  const seo = resolveContentSeo(content);

  return {
    title: content.title,
    slug: content.slug,
    html: renderContentMarkdown(content.body),
    excerpt: content.excerpt,
    type: content.type,
    category: {
      name: content.category.name,
      slug: content.category.slug,
    },
    tags: content.tagAssignments.map((assignment) => assignment.tag.slug),
    cover: cover
      ? {
          url: cover.url,
          altText: cover.altText,
          width: cover.width,
          height: cover.height,
        }
      : null,
    media: active.map((item) => ({
      url: item.url,
      altText: item.altText,
      caption: item.caption,
      width: item.width,
      height: item.height,
      isCover: item.isCover,
    })),
    event: content.event
      ? {
          id: content.event.id,
          title: content.event.title,
          startAt: iso(content.event.firstScheduleDate),
        }
      : null,
    seo: {
      title: seo.metaTitle,
      description: seo.metaDescription,
      ogTitle: seo.ogTitle,
      ogDescription: seo.ogDescription,
      ogImage: seo.ogImageUrl,
    },
    publishedAt: iso(content.publishedAt),
    updatedAt: content.updatedAt.toISOString(),
  };
}
