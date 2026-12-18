import { ApiError } from "@/lib/api/errors";
import { REPORT_DEFINITIONS } from "./catalog";
import {
  MAX_RANGE_YEARS,
  type ReportType,
} from "./constants";
import {
  addDays,
  assertMaxYears,
  isDateOnly,
  parsePeriod,
  periodDateRange,
  resolveDateOnlyRange,
} from "./utils";

const DATE_RANGE_REPORTS = new Set<ReportType>([
  "WORSHIP_ATTENDANCE",
  "EVENTS",
  "ADMINISTRATION",
  "FINANCE_TRANSACTIONS",
  "FINANCE_TRANSFERS",
]);

function invalidFilter(message = "Filter laporan tidak valid."): ApiError {
  return new ApiError(422, "REPORT_FILTER_INVALID", message);
}

function assertOneYear(from: string, to: string): void {
  if (to > addDays(from, 366)) {
    throw new ApiError(
      422,
      "REPORT_RANGE_TOO_LARGE",
      "Rentang laporan maksimal 1 tahun.",
    );
  }
}

function assertOrder(from: string, to: string): void {
  if (from > to) {
    throw new ApiError(
      422,
      "REPORT_DATE_RANGE_INVALID",
      "Rentang tanggal tidak valid.",
    );
  }
}

export type ValidateReportFilterOptions = {
  now?: Date;
  scheduleMode?: boolean;
};

export function validateReportFilters(
  reportType: ReportType,
  rawFilters: Record<string, unknown>,
  options: ValidateReportFilterOptions = {},
): Record<string, unknown> {
  if (
    !rawFilters ||
    typeof rawFilters !== "object" ||
    Array.isArray(rawFilters)
  ) {
    throw invalidFilter();
  }

  if (Buffer.byteLength(JSON.stringify(rawFilters), "utf8") > 4_096) {
    throw invalidFilter("Filter laporan melebihi 4 KB.");
  }

  const definition = REPORT_DEFINITIONS[reportType];
  const allowed = new Map(
    definition.filters.map((filter) => [filter.key, filter]),
  );
  const normalized: Record<string, unknown> = {};

  for (const [rawKey, rawValue] of Object.entries(rawFilters)) {
    const key = rawKey.trim();

    if (key.toLowerCase().includes("nik")) {
      throw new ApiError(
        422,
        "REPORT_FIELD_NOT_ALLOWED",
        "Kolom tidak diizinkan pada laporan ini.",
      );
    }

    const filter = allowed.get(key);

    if (!filter) {
      throw invalidFilter();
    }

    if (rawValue === null || rawValue === undefined || rawValue === "") {
      continue;
    }

    if (filter.type === "boolean") {
      const parsed =
        rawValue === true || rawValue === "true"
          ? true
          : rawValue === false || rawValue === "false"
            ? false
            : null;

      if (parsed === null) {
        throw invalidFilter();
      }

      if (parsed) {
        normalized[key] = true;
      }
      continue;
    }

    if (typeof rawValue !== "string") {
      throw invalidFilter();
    }

    const value = rawValue.trim();

    if (value === "") {
      continue;
    }

    if (filter.type === "date") {
      if (!isDateOnly(value)) {
        throw new ApiError(
          422,
          "REPORT_DATE_RANGE_INVALID",
          "Rentang tanggal tidak valid.",
        );
      }
      normalized[key] = value;
      continue;
    }

    if (filter.type === "period") {
      parsePeriod(value);
      normalized[key] = value;
      continue;
    }

    if (filter.type === "uuid") {
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          value,
        )
      ) {
        throw invalidFilter();
      }
      normalized[key] = value;
      continue;
    }

    if (filter.type === "enum") {
      if (!filter.options?.includes(value)) {
        throw invalidFilter();
      }
      normalized[key] = value;
      continue;
    }

    normalized[key] = value;
  }

  if (reportType === "MEMBERS") {
    if (!normalized.status) {
      normalized.status = "ACTIVE";
    }

    if (normalized.joinedFrom && normalized.joinedTo) {
      assertOrder(
        String(normalized.joinedFrom),
        String(normalized.joinedTo),
      );
      assertMaxYears(
        {
          from: String(normalized.joinedFrom),
          to: String(normalized.joinedTo),
        },
        MAX_RANGE_YEARS,
      );
    }
  }

  if (reportType === "FAMILIES") {
    if (normalized.createdFrom && normalized.createdTo) {
      assertOrder(
        String(normalized.createdFrom),
        String(normalized.createdTo),
      );
      assertMaxYears(
        {
          from: String(normalized.createdFrom),
          to: String(normalized.createdTo),
        },
        MAX_RANGE_YEARS,
      );
    }
  }

  if (DATE_RANGE_REPORTS.has(reportType)) {
    if (options.scheduleMode) {
      if (normalized.dateFrom && normalized.dateTo) {
        assertOrder(
          String(normalized.dateFrom),
          String(normalized.dateTo),
        );
      }
    } else {
      const range = resolveDateOnlyRange(
        {
          dateFrom: normalized.dateFrom as string | undefined,
          dateTo: normalized.dateTo as string | undefined,
        },
        { defaultDays: 30, now: options.now },
      );
      assertOrder(range.from, range.to);
      assertOneYear(range.from, range.to);
      normalized.dateFrom = range.from;
      normalized.dateTo = range.to;
    }
  }

  if (reportType === "FINANCE_SUMMARY") {
    if (options.scheduleMode) {
      if (Boolean(normalized.periodFrom) !== Boolean(normalized.periodTo)) {
        throw new ApiError(
          422,
          "REPORT_PERIOD_INVALID",
          "Periode harus berformat YYYY-MM.",
        );
      }

      if (normalized.periodFrom && normalized.periodTo) {
        periodDateRange(
          String(normalized.periodFrom),
          String(normalized.periodTo),
        );
      }
    } else {
      if (!normalized.periodFrom || !normalized.periodTo) {
        throw new ApiError(
          422,
          "REPORT_PERIOD_INVALID",
          "Periode harus berformat YYYY-MM.",
        );
      }

      periodDateRange(
        String(normalized.periodFrom),
        String(normalized.periodTo),
      );
    }
  }

  return normalized;
}
