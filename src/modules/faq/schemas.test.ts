import { describe, expect, it } from "vitest";
import {
  faqArchiveSchema,
  faqCategoryCreateSchema,
  faqListQuerySchema,
  faqPublicQuerySchema,
  faqUpdateSchema,
} from "./schemas";

describe("FAQ schemas", () => {
  it("parses list filters from query strings", () => {
    const query = faqListQuerySchema.parse({
      status: "DRAFT,PUBLISHED",
      isFeatured: "true",
      page: "2",
    });

    expect(query.status).toEqual(["DRAFT", "PUBLISHED"]);
    expect(query.isFeatured).toBe(true);
    expect(query.page).toBe(2);
  });

  it("requires at least one update field", () => {
    expect(faqUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      faqUpdateSchema.safeParse({ featuredOrder: "3" }).data?.featuredOrder,
    ).toBe(3);
    expect(
      faqUpdateSchema.safeParse({ featuredOrder: null }).data?.featuredOrder,
    ).toBeNull();
  });

  it("validates category slug and sort order", () => {
    expect(
      faqCategoryCreateSchema.safeParse({
        name: "Umum",
        slug: "Bukan Slug",
      }).success,
    ).toBe(false);
    expect(
      faqCategoryCreateSchema.safeParse({
        name: "Umum",
        slug: "umum",
        sortOrder: 1000,
      }).success,
    ).toBe(false);
  });

  it("allows an empty archive reason for the service error code", () => {
    expect(faqArchiveSchema.parse({ reason: "" }).reason).toBe("");
  });

  it("caps public pagination", () => {
    expect(faqPublicQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(faqPublicQuerySchema.parse({}).limit).toBe(20);
  });
});
