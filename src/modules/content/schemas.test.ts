import { describe, expect, it } from "vitest";
import {
  contentCreateSchema,
  contentListQuerySchema,
  contentPublicQuerySchema,
  contentUpdateSchema,
  slugifyContentTitle,
} from "./schemas";

describe("Content schemas", () => {
  it("parses list filters from query strings", () => {
    const query = contentListQuerySchema.parse({
      status: "DRAFT,PUBLISHED",
      isFeatured: "true",
      page: "2",
    });

    expect(query.status).toEqual(["DRAFT", "PUBLISHED"]);
    expect(query.isFeatured).toBe(true);
    expect(query.page).toBe(2);
  });

  it("requires a category, body, and valid slug", () => {
    const valid = {
      type: "NEWS",
      categoryId: "0193f2c4-2222-7000-8000-000000000001",
      title: "Ibadah Minggu Advent",
      body: "a".repeat(50),
    };

    expect(contentCreateSchema.safeParse(valid).success).toBe(true);
    expect(
      contentCreateSchema.safeParse({ ...valid, slug: "Bukan Slug" }).success,
    ).toBe(false);
    expect(
      contentCreateSchema.safeParse({ ...valid, body: "pendek" }).success,
    ).toBe(false);
  });

  it("requires at least one update field and limits SEO fields", () => {
    expect(contentUpdateSchema.safeParse({ expectedUpdatedAt: new Date().toISOString() }).success).toBe(false);
    expect(
      contentUpdateSchema.safeParse({
        expectedUpdatedAt: new Date().toISOString(),
        metaTitle: "a".repeat(1_001),
      }).success,
    ).toBe(false);
    expect(
      contentUpdateSchema.parse({
        expectedUpdatedAt: new Date().toISOString(),
        metaTitle: "   ",
      }).metaTitle,
    ).toBeNull();
  });

  it("caps public pagination and defaults to nine items", () => {
    expect(contentPublicQuerySchema.parse({}).limit).toBe(9);
    expect(contentPublicQuerySchema.safeParse({ limit: 25 }).success).toBe(false);
  });

  it("makes a kebab-case slug from the title", () => {
    expect(slugifyContentTitle("Ibadah Minggu Advent 2026")).toBe(
      "ibadah-minggu-advent-2026",
    );
    expect(slugifyContentTitle("  GKJW — Mulyorejo  ")).toBe("gkjw-mulyorejo");
  });
});
