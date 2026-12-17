import { describe, expect, it } from "vitest";
import {
  galleryDeleteSchema,
  galleryListQuerySchema,
  galleryPublicQuerySchema,
  galleryUpdateSchema,
  galleryUploadFormSchema,
} from "./schemas";

describe("Gallery schemas", () => {
  it("parses upload form defaults and normalizes form booleans", () => {
    const parsed = galleryUploadFormSchema.parse({
      title: "Baptisan Jemaat",
      documentationDate: "2026-11-23",
      altText: "Pendeta membaptis anggota jemaat",
      consentConfirmed: "true",
      isPublished: "false",
      sortOrder: "2",
    });

    expect(parsed.slug).toBeUndefined();
    expect(parsed.description).toBeUndefined();
    expect(parsed.containsChild).toBe(false);
    expect(parsed.consentConfirmed).toBe(true);
    expect(parsed.isPublished).toBe(false);
    expect(parsed.sortOrder).toBe(2);
  });

  it("rejects invalid metadata and calendar dates", () => {
    expect(
      galleryUploadFormSchema.safeParse({
        title: "ab",
        documentationDate: "2026-11-23",
        altText: "Alt valid",
      }).success,
    ).toBe(false);
    expect(
      galleryUploadFormSchema.safeParse({
        title: "Baptisan",
        documentationDate: "2026-02-30",
        altText: "Alt valid",
      }).success,
    ).toBe(false);
    expect(
      galleryUploadFormSchema.safeParse({
        title: "Baptisan",
        documentationDate: "1899-12-31",
        altText: "Alt valid",
      }).success,
    ).toBe(false);
    expect(
      galleryUploadFormSchema.safeParse({
        title: "Baptisan",
        documentationDate: "2026-11-23",
        altText: "Alt",
        slug: "Slug Tidak Valid",
      }).success,
    ).toBe(false);
    expect(
      galleryUploadFormSchema.safeParse({
        title: "Baptisan",
        documentationDate: "2026-11-23",
        altText: "Alt valid",
        sortOrder: 1000,
      }).success,
    ).toBe(false);
  });

  it("requires expectedUpdatedAt and at least one field for updates", () => {
    const expectedUpdatedAt = new Date().toISOString();

    expect(galleryUpdateSchema.safeParse({ title: "Judul" }).success).toBe(
      false,
    );
    expect(
      galleryUpdateSchema.safeParse({
        expectedUpdatedAt,
      }).success,
    ).toBe(false);
    const parsed = galleryUpdateSchema.parse({
      slug: "baptisan-2026",
      consentConfirmed: false,
      expectedUpdatedAt,
    });

    expect(parsed.slug).toBe("baptisan-2026");
    expect(parsed.consentConfirmed).toBe(false);
  });

  it("parses list, public, and delete query/body defaults", () => {
    const list = galleryListQuerySchema.parse({ isPublished: "true" });
    expect(list.page).toBe(1);
    expect(list.limit).toBe(24);
    expect(list.sort).toBe("documentationDate");
    expect(list.order).toBe("desc");
    expect(list.isPublished).toBe(true);

    const publicQuery = galleryPublicQuerySchema.parse({});
    expect(publicQuery.page).toBe(1);
    expect(publicQuery.limit).toBe(12);
    expect(publicQuery).toEqual({ page: 1, limit: 12 });

    expect(galleryDeleteSchema.parse({})).toEqual({});
    expect(
      galleryDeleteSchema.safeParse({ reason: "a".repeat(301) }).success,
    ).toBe(false);
  });
});
