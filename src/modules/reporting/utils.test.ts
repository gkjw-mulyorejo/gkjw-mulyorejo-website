import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { REPORT_DEFINITIONS, REPORT_COLUMNS } from "./catalog";
import { REPORT_TYPES } from "./constants";
import { validateReportFilters } from "./filters";
import {
  addDays,
  applySchedulePeriodFilters,
  computeNextRunAt,
  currentPeriodRange,
  csvCell,
  formatRupiah,
  hashFilters,
  isDateOnly,
  parsePeriod,
  periodDateRange,
  reportFilename,
  reportStorageKey,
  resolveDateOnlyRange,
  safeSpreadsheetCell,
  wibDateOnly,
} from "./utils";

function expectApiError(fn: () => unknown, code: string, status?: number): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(code);
    if (status !== undefined) {
      expect((error as ApiError).status).toBe(status);
    }
    return;
  }

  throw new Error(`Expected ApiError ${code}`);
}

describe("Reporting catalog", () => {
  it("defines all nine report types with supported formats", () => {
    expect(REPORT_TYPES).toHaveLength(9);
    expect(new Set(REPORT_TYPES).size).toBe(9);

    for (const type of REPORT_TYPES) {
      expect(REPORT_DEFINITIONS[type].formats).toEqual(["PDF", "XLSX", "CSV"]);
      expect(REPORT_COLUMNS[type].length).toBeGreaterThan(0);
    }
  });

  it("never exposes NIK or contact columns by default in members report", () => {
    const keys = REPORT_COLUMNS.MEMBERS.map((column) => column.key);

    expect(keys.some((key) => key.toLowerCase().includes("nik"))).toBe(false);
    expect(keys).not.toContain("address");
    expect(keys).not.toContain("phone");
  });
});

describe("Reporting filter validation", () => {
  const now = new Date("2026-12-18T03:00:00.000Z");

  it("defaults members status to ACTIVE and defaults date reports to 30 days", () => {
    expect(validateReportFilters("MEMBERS", {}, { now })).toEqual({
      status: "ACTIVE",
    });

    expect(
      validateReportFilters("WORSHIP_ATTENDANCE", {}, { now }),
    ).toEqual({
      dateFrom: "2026-11-19",
      dateTo: "2026-12-18",
    });
  });

  it("rejects invalid, reversed and too-wide date ranges", () => {
    expectApiError(
      () =>
        validateReportFilters(
          "WORSHIP_ATTENDANCE",
          { dateFrom: "2026-12-10", dateTo: "2026-12-01" },
          { now },
        ),
      "REPORT_DATE_RANGE_INVALID",
      422,
    );

    expectApiError(
      () =>
        validateReportFilters(
          "WORSHIP_ATTENDANCE",
          { dateFrom: "2024-01-01", dateTo: "2026-01-02" },
          { now },
        ),
      "REPORT_RANGE_TOO_LARGE",
      422,
    );

    expectApiError(
      () =>
        validateReportFilters(
          "WORSHIP_ATTENDANCE",
          { dateFrom: "2026-02-29", dateTo: "2026-03-01" },
          { now },
        ),
      "REPORT_DATE_RANGE_INVALID",
      422,
    );
  });

  it("rejects invalid finance periods and periods over 24 months", () => {
    expect(() => parsePeriod("2026-13")).toThrow(ApiError);

    expectApiError(
      () =>
        validateReportFilters(
          "FINANCE_SUMMARY",
          { periodFrom: "2026-01", periodTo: "2028-02" },
          { now },
        ),
      "REPORT_RANGE_TOO_LARGE",
      422,
    );

    expectApiError(
      () =>
        validateReportFilters(
          "FINANCE_SUMMARY",
          { periodFrom: "2026-01" },
          { now },
        ),
      "REPORT_PERIOD_INVALID",
      422,
    );
  });

  it("rejects irrelevant, unknown and NIK filters", () => {
    expectApiError(
      () =>
        validateReportFilters(
          "MEMBERS",
          { periodFrom: "2026-01" },
          { now },
        ),
      "REPORT_FILTER_INVALID",
      422,
    );

    expectApiError(
      () => validateReportFilters("MEMBERS", { nik: "123" }, { now }),
      "REPORT_FIELD_NOT_ALLOWED",
      422,
    );

    expectApiError(
      () => validateReportFilters("MEMBERS", { unknownColumn: "x" }, { now }),
      "REPORT_FILTER_INVALID",
      422,
    );
  });

  it("keeps includeContact only when explicitly true", () => {
    expect(
      validateReportFilters("MEMBERS", { includeContact: true }, { now }),
    ).toMatchObject({ includeContact: true, status: "ACTIVE" });

    expect(
      validateReportFilters("MEMBERS", { includeContact: false }, { now }),
    ).toEqual({ status: "ACTIVE" });
  });

  it("accepts schedule mode without absolute dates and replaces them at run time", () => {
    expect(
      validateReportFilters("FINANCE_SUMMARY", {}, { now, scheduleMode: true }),
    ).toEqual({});

    expect(
      validateReportFilters(
        "WORSHIP_ATTENDANCE",
        { dateFrom: "2025-01-01", dateTo: "2025-01-31" },
        { now, scheduleMode: true },
      ),
    ).toEqual({ dateFrom: "2025-01-01", dateTo: "2025-01-31" });

    expect(
      applySchedulePeriodFilters(
        "WORSHIP_ATTENDANCE",
        { dateFrom: "2025-01-01", dateTo: "2025-01-31" },
        "MONTHLY",
        now,
      ),
    ).toEqual({ dateFrom: "2026-12-01", dateTo: "2026-12-31" });

    expect(
      applySchedulePeriodFilters(
        "FINANCE_SUMMARY",
        { periodFrom: "2025-01", periodTo: "2025-03" },
        "MONTHLY",
        now,
      ),
    ).toEqual({ periodFrom: "2026-12", periodTo: "2026-12" });
  });
});

describe("Reporting date and period utilities", () => {
  it("validates date-only and period strings", () => {
    expect(isDateOnly("2026-12-18")).toBe(true);
    expect(isDateOnly("2026-02-29")).toBe(false);
    expect(() => parsePeriod("2026-00")).toThrow(ApiError);
    expect(periodDateRange("2026-01", "2026-02")).toEqual({
      from: "2026-01-01",
      to: "2026-02-28",
    });
  });

  it("resolves defaults in Asia/Jakarta", () => {
    const now = new Date("2026-12-17T17:30:00.000Z");

    expect(wibDateOnly(now)).toBe("2026-12-18");
    expect(resolveDateOnlyRange({}, { now })).toEqual({
      from: "2026-11-19",
      to: "2026-12-18",
    });
    expect(resolveDateOnlyRange({}, { defaultDays: null, now })).toEqual({
      from: "",
      to: "",
    });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("computes current period ranges for schedule frequencies", () => {
    const now = new Date("2026-12-18T03:00:00.000Z");

    expect(currentPeriodRange("DAILY", now)).toEqual({
      from: "2026-12-18",
      to: "2026-12-18",
    });
    expect(currentPeriodRange("WEEKLY", now)).toEqual({
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(currentPeriodRange("MONTHLY", now)).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });

  it("computes next run at in WIB as UTC", () => {
    const now = new Date("2026-12-20T05:00:00.000Z");

    expect(
      computeNextRunAt({
        frequency: "WEEKLY",
        dayOfWeek: 1,
        timeOfDay: "06:00",
        now,
      }).toISOString(),
    ).toBe("2026-12-20T23:00:00.000Z");

    expect(
      computeNextRunAt({
        frequency: "DAILY",
        timeOfDay: "06:00",
        now: new Date("2026-12-18T00:00:00.000Z"),
      }).toISOString(),
    ).toBe("2026-12-18T23:00:00.000Z");

    expect(
      computeNextRunAt({
        frequency: "MONTHLY",
        dayOfMonth: 1,
        timeOfDay: "06:00",
        now: new Date("2026-12-18T03:00:00.000Z"),
      }).toISOString(),
    ).toBe("2026-12-31T23:00:00.000Z");
  });
});

describe("Reporting formatting helpers", () => {
  it("formats rupiah and escapes spreadsheet formula prefixes", () => {
    expect(formatRupiah(1_000_000)).toBe("Rp 1.000.000");
    expect(safeSpreadsheetCell("=cmd")).toBe("'=cmd");
    expect(safeSpreadsheetCell("+1")).toBe("'+1");
    expect(safeSpreadsheetCell("-1")).toBe("'-1");
    expect(safeSpreadsheetCell("@SUM")).toBe("'@SUM");
    expect(safeSpreadsheetCell("normal")).toBe("normal");
    expect(csvCell('a,b"c')).toBe('"a,b""c"');
  });

  it("builds meaningful file names and private storage keys", () => {
    const createdAt = new Date("2026-11-27T18:00:00.000Z");

    expect(reportFilename("MEMBERS", createdAt, "pdf")).toBe(
      "Daftar-Anggota-20261128.pdf",
    );
    expect(reportStorageKey("run-1", createdAt)).toBe("reports/2026/11/run-1");
  });

  it("hashes filters deterministically regardless of key order", () => {
    expect(hashFilters({ a: 1, b: 2 })).toBe(hashFilters({ b: 2, a: 1 }));
    expect(hashFilters({ a: 1 })).not.toBe(hashFilters({ a: 2 }));
  });
});
