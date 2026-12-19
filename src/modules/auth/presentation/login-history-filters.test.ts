import { describe, expect, it } from "vitest";
import { parseLoginHistoryFilters } from "./login-history-filters";

describe("parseLoginHistoryFilters", () => {
  it("returns empty filters with page 1 for missing params", () => {
    expect(parseLoginHistoryFilters({})).toEqual({ page: 1 });
  });

  it("keeps valid values", () => {
    expect(
      parseLoginHistoryFilters({
        result: "FAILED",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-19",
        page: "3",
      }),
    ).toEqual({
      result: "FAILED",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-19",
      page: 3,
    });
  });

  it("drops invalid values and takes the first array entry", () => {
    expect(
      parseLoginHistoryFilters({
        result: "UNKNOWN",
        dateFrom: "19-12-2026",
        dateTo: ["2026-12-19", "2026-12-20"],
        page: ["2", "4"],
      }),
    ).toEqual({ dateTo: "2026-12-19", page: 2 });
    expect(parseLoginHistoryFilters({ page: "0" }).page).toBe(1);
    expect(parseLoginHistoryFilters({ page: "abc" }).page).toBe(1);
  });
});
