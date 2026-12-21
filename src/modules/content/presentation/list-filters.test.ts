import { describe, expect, it } from "vitest";
import {
  buildContentListHref,
  hasContentListFilters,
  parseContentListFilters,
} from "./list-filters";

const CATEGORY_ID = "0193f2c4-2222-7000-8000-000000000001";

describe("parseContentListFilters", () => {
  it("returns defaults for empty search params", () => {
    expect(parseContentListFilters({})).toEqual({ page: 1 });
    expect(hasContentListFilters(parseContentListFilters({}))).toBe(false);
  });

  it("parses valid filters", () => {
    const filters = parseContentListFilters({
      search: " advent ",
      type: "NEWS",
      status: "PUBLISHED",
      categoryId: CATEGORY_ID,
      dateFrom: "2026-12-01",
      dateTo: "2026-12-19",
      isFeatured: "true",
      page: "2",
    });

    expect(filters).toEqual({
      search: "advent",
      type: "NEWS",
      status: "PUBLISHED",
      categoryId: CATEGORY_ID,
      dateFrom: "2026-12-01",
      dateTo: "2026-12-19",
      isFeatured: true,
      page: 2,
    });
    expect(hasContentListFilters(filters)).toBe(true);
  });

  it("drops invalid values but keeps the valid ones", () => {
    const filters = parseContentListFilters({
      type: "UNKNOWN",
      status: "BROKEN",
      categoryId: "not-a-uuid",
      dateFrom: "1-12-2026",
      isFeatured: "maybe",
      page: "0",
    });

    expect(filters).toEqual({ page: 1 });
  });
});

describe("buildContentListHref", () => {
  it("builds a query string and omits defaults", () => {
    expect(buildContentListHref({ page: 1 })).toBe("/cms/content");
    expect(
      buildContentListHref(
        { search: "advent", status: "DRAFT", isFeatured: false, page: 1 },
        3,
      ),
    ).toBe(
      "/cms/content?search=advent&status=DRAFT&isFeatured=false&page=3",
    );
  });
});
