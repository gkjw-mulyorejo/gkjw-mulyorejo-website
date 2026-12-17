import { describe, expect, it } from "vitest";
import {
  toGalleryImage,
  toGalleryImageSummary,
  toPublicGalleryDetail,
  toPublicGalleryImage,
  type GalleryImageLike,
} from "./serializers";

const createdAt = new Date("2026-11-24T00:59:00.000Z");
const documentationDate = new Date("2026-11-23T00:00:00.000Z");
const url =
  "https://res.cloudinary.com/demo/image/upload/v1/public/gallery/2026/11/uuid.jpg";

const image: GalleryImageLike = {
  id: "0193f2c4-4444-7000-8000-000000000001",
  title: "Baptisan Jemaat",
  slug: "baptisan-jemaat",
  description: "Dokumentasi baptisan pada ibadah Minggu.",
  documentationDate,
  storageKey: "public/gallery/2026/11/uuid.jpg",
  publicId: "public/gallery/2026/11/uuid",
  url,
  originalFilename: "baptisan.jpg",
  altText: "Pendeta membaptis seorang anggota jemaat",
  mimeType: "image/jpeg",
  sizeBytes: 1_000_000,
  width: 2000,
  height: 2000,
  aspectRatio: 1,
  sortOrder: 0,
  isPublished: true,
  publishedAt: new Date("2026-11-24T01:00:00.000Z"),
  consentConfirmed: true,
  uploadedBy: "0193f2c4-4444-7000-8000-000000000002",
  createdAt,
  updatedAt: new Date("2026-11-24T01:00:00.000Z"),
  deletedAt: null,
  uploadedByUser: {
    id: "0193f2c4-4444-7000-8000-000000000002",
    fullName: "Pengelola Konten",
  },
};

describe("Gallery serializers", () => {
  it("serializes the full CMS photo with image variants", () => {
    const result = toGalleryImage(image);

    expect(result.slug).toBe("baptisan-jemaat");
    expect(result.documentationDate).toBe("2026-11-23");
    expect(result.aspectRatio).toBe(1);
    expect(result.image.url).toBe(url);
    expect(result.image.thumb).toContain("/upload/w_400,h_400,c_fill/");
    expect(result.image.card).toContain("/upload/w_800,h_800,c_fill/");
    expect(result.image.detail).toContain("/upload/w_1200,h_1200,c_fill/");
    expect(result.uploadedBy).toEqual({
      id: "0193f2c4-4444-7000-8000-000000000002",
      fullName: "Pengelola Konten",
    });
  });

  it("serializes the compact CMS list summary", () => {
    const summary = toGalleryImageSummary(image);

    expect(summary).toEqual({
      id: image.id,
      title: "Baptisan Jemaat",
      slug: "baptisan-jemaat",
      documentationDate: "2026-11-23",
      isPublished: true,
      image: {
        thumb: expect.stringContaining("/upload/w_400,h_400,c_fill/"),
      },
      createdAt: createdAt.toISOString(),
    });
  });

  it("serializes public list and detail with SEO fallback", () => {
    const listItem = toPublicGalleryImage(image);
    expect(listItem).not.toHaveProperty("id");
    expect(listItem.image.detail).toContain("/upload/w_1200,h_1200,c_fill/");

    const detail = toPublicGalleryDetail({ ...image, description: null });
    expect(detail.seo).toEqual({
      title: "Baptisan Jemaat — Galeri",
      description: "Baptisan Jemaat",
      ogImage: detail.image.og,
    });
    expect(detail.image.og).toContain("/upload/w_1200,h_1200,c_fill/");
  });
});
