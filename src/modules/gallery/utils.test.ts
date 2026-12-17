import { describe, expect, it } from "vitest";
import {
  dateOnlyFromDate,
  dateOnlyToUtc,
  galleryAspectRatio,
  galleryCloudinaryVariant,
  galleryStorageKey,
  galleryToday,
  isFutureDocumentationDate,
  isGalleryAspectRatioValid,
  isValidGallerySlug,
  slugifyGalleryTitle,
} from "./utils";

describe("Gallery utils", () => {
  it("slugifies titles into valid kebab-case slugs", () => {
    expect(slugifyGalleryTitle("Baptisan Jemaat — 2026!")).toBe(
      "baptisan-jemaat-2026",
    );
    expect(isValidGallerySlug("baptisan-jemaat")).toBe(true);
    expect(isValidGallerySlug("-baptisan")).toBe(false);
    expect(isValidGallerySlug("ab")).toBe(false);
  });

  it("checks documentation date against today in Asia/Jakarta", () => {
    const now = new Date("2026-11-23T17:30:00.000Z");

    expect(galleryToday(now)).toBe("2026-11-24");
    expect(isFutureDocumentationDate("2026-11-25", now)).toBe(true);
    expect(isFutureDocumentationDate("2026-11-24", now)).toBe(false);
  });

  it("accepts square images with a one percent tolerance", () => {
    expect(galleryAspectRatio(2000, 2000)).toBe(1);
    expect(isGalleryAspectRatioValid(1000, 1006)).toBe(true);
    expect(isGalleryAspectRatioValid(1000, 1011)).toBe(false);
    expect(isGalleryAspectRatioValid(1600, 900)).toBe(false);
  });

  it("builds storage keys and Cloudinary variants", () => {
    expect(galleryStorageKey("public/gallery/2026/11/uuid", "image/jpeg")).toBe(
      "public/gallery/2026/11/uuid.jpg",
    );
    expect(() => galleryStorageKey("public/gallery/2026/11/uuid", "image/gif")).toThrow();

    const url =
      "https://res.cloudinary.com/demo/image/upload/v1/public/gallery/2026/11/uuid.jpg";
    expect(galleryCloudinaryVariant(url, 400, 400)).toBe(
      "https://res.cloudinary.com/demo/image/upload/w_400,h_400,c_fill/v1/public/gallery/2026/11/uuid.jpg",
    );
    expect(galleryCloudinaryVariant("https://example.com/photo.jpg", 400, 400)).toBe(
      "https://example.com/photo.jpg",
    );
  });

  it("converts date-only values consistently", () => {
    const date = dateOnlyToUtc("2026-11-23");
    expect(date.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(dateOnlyFromDate(date)).toBe("2026-11-23");
  });
});
