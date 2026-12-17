import { describe, expect, it } from "vitest";
import {
  parseContentSnapshot,
  resolveContentSeo,
  toContentSnapshot,
  toPublicContentDetail,
  type ContentLike,
  type ContentMediaLike,
} from "./serializers";

const media: ContentMediaLike = {
  id: "media-1",
  contentId: "content-1",
  isCover: true,
  storageKey: "public/content/2026/12/media-1.jpg",
  publicId: "public/content/2026/12/media-1",
  url: "https://cdn.example.com/content.jpg",
  altText: "Jemaat beribadah",
  caption: null,
  mimeType: "image/jpeg",
  sizeBytes: 1000,
  width: 1600,
  height: 900,
  aspectRatio: { toString: () => "1.7778" },
  sortOrder: 0,
  consentConfirmed: false,
  deletedAt: null,
  createdAt: new Date("2026-12-15T00:00:00.000Z"),
};

const content: ContentLike = {
  id: "content-1",
  type: "NEWS",
  categoryId: "category-1",
  title: "Ibadah Minggu Advent",
  slug: "ibadah-minggu-advent",
  excerpt: "Jemaat berkumpul dalam ibadah Advent pertama.",
  body: "a".repeat(50),
  status: "PUBLISHED",
  eventId: null,
  isFeatured: false,
  metaTitle: null,
  metaDescription: null,
  ogTitle: null,
  ogDescription: null,
  ogImageUrl: null,
  scheduledAt: null,
  publishedAt: new Date("2026-12-15T01:00:00.000Z"),
  archivedAt: null,
  archiveReason: null,
  publishedBy: null,
  createdAt: new Date("2026-12-14T00:00:00.000Z"),
  updatedAt: new Date("2026-12-15T00:00:00.000Z"),
  category: { id: "category-1", name: "Berita", slug: "berita" },
  event: null,
  tagAssignments: [{ tag: { id: "tag-1", name: "ibadah", slug: "ibadah" } }],
  media: [media],
};

describe("Content serializers", () => {
  it("falls back to title, excerpt, and cover", () => {
    const seo = resolveContentSeo(content);

    expect(seo.metaTitle).toBe("Ibadah Minggu Advent");
    expect(seo.metaDescription).toBe(
      "Jemaat berkumpul dalam ibadah Advent pertama.",
    );
    expect(seo.ogImageUrl).toBe(media.url);
  });

  it("keeps explicit SEO values", () => {
    const seo = resolveContentSeo({
      ...content,
      metaTitle: "Meta khusus",
      ogTitle: "OG khusus",
    });

    expect(seo.metaTitle).toBe("Meta khusus");
    expect(seo.ogTitle).toBe("OG khusus");
  });

  it("round-trips a snapshot", () => {
    const snapshot = toContentSnapshot(content);
    const parsed = parseContentSnapshot(snapshot);

    expect(parsed).toEqual(snapshot);
    expect(parsed.coverMediaId).toBe(media.id);
    expect(parsed.tagIds).toEqual(["tag-1"]);
  });

  it("builds the public detail without private fields", () => {
    const detail = toPublicContentDetail(content);

    expect(detail.slug).toBe("ibadah-minggu-advent");
    expect(detail.tags).toEqual(["ibadah"]);
    expect(detail.seo.title).toBe("Ibadah Minggu Advent");
    expect(detail).not.toHaveProperty("createdBy");
  });
});
