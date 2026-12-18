import { createHash } from "node:crypto";
import { ApiError } from "@/lib/api/errors";
import { dateOnlyToUtc, formatDateOnly, todayWibDate } from "@/modules/members/normalize";
import {
  MAX_FINANCE_PERIOD_MONTHS,
  MAX_RANGE_YEARS,
  WIB_OFFSET_MS,
  type ReportFrequency,
  type ReportType,
} from "./constants";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_PATTERN = /^(\d{4})-(\d{2})$/;

export type DateRange = { from: Date; to: Date };
export type DateOnlyRange = { from: string; to: string };

export function isDateOnly(value: string): boolean {
  const match = DATE_ONLY_PATTERN.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function wibDateOnly(value: Date): string {
  return new Date(value.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

export function wibStartOfDay(date: string): Date {
  return new Date(`${date}T00:00:00+07:00`);
}

export function wibEndOfDay(date: string): Date {
  return new Date(`${date}T23:59:59.999+07:00`);
}

export function currentWibDate(now: Date = new Date()): string {
  return todayWibDate(now);
}

export function addDays(date: string, days: number): string {
  const value = dateOnlyToUtc(date);
  value.setUTCDate(value.getUTCDate() + days);
  return formatDateOnly(value);
}

export function resolveDateOnlyRange(
  input: { dateFrom?: string | null; dateTo?: string | null },
  options: { defaultDays?: number | null; now?: Date } = {},
): DateOnlyRange {
  const now = options.now ?? new Date();
  const today = currentWibDate(now);
  const defaultDays = options.defaultDays === undefined ? 30 : options.defaultDays;

  if (!input.dateFrom && !input.dateTo && defaultDays === null) {
    return { from: "", to: "" };
  }

  const to = input.dateTo || today;
  const from =
    input.dateFrom ||
    (defaultDays === null ? addDays(to, -29) : addDays(to, -(defaultDays - 1)));

  if (!isDateOnly(from) || !isDateOnly(to)) {
    throw new ApiError(
      422,
      "REPORT_DATE_RANGE_INVALID",
      "Rentang tanggal tidak valid.",
    );
  }

  if (from > to) {
    throw new ApiError(
      422,
      "REPORT_DATE_RANGE_INVALID",
      "Rentang tanggal tidak valid.",
    );
  }

  return { from, to };
}

export function assertMaxYears(
  range: DateOnlyRange,
  years = MAX_RANGE_YEARS,
): void {
  if (!range.from || !range.to) {
    return;
  }

  const maxTo = `${Number(range.from.slice(0, 4)) + years}${range.from.slice(4)}`;

  if (range.to > maxTo) {
    throw new ApiError(
      422,
      "REPORT_RANGE_TOO_LARGE",
      `Rentang laporan maksimal ${years} tahun.`,
    );
  }
}

export function parsePeriod(value: string): { year: number; month: number } {
  const match = PERIOD_PATTERN.exec(value);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);

  if (!match || !Number.isInteger(year) || month < 1 || month > 12) {
    throw new ApiError(
      422,
      "REPORT_PERIOD_INVALID",
      "Periode harus berformat YYYY-MM.",
    );
  }

  return { year, month };
}

export function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function periodDateRange(periodFrom: string, periodTo: string): DateOnlyRange {
  const from = parsePeriod(periodFrom);
  const to = parsePeriod(periodTo);

  if (periodFrom > periodTo) {
    throw new ApiError(
      422,
      "REPORT_PERIOD_INVALID",
      "Periode akhir tidak boleh sebelum periode awal.",
    );
  }

  const months =
    (to.year - from.year) * 12 + (to.month - from.month) + 1;

  if (months > MAX_FINANCE_PERIOD_MONTHS) {
    throw new ApiError(
      422,
      "REPORT_RANGE_TOO_LARGE",
      "Rentang periode laporan maksimal 24 bulan.",
    );
  }

  const lastDay = new Date(Date.UTC(to.year, to.month, 0)).getUTCDate();

  return {
    from: `${periodFrom}-01`,
    to: `${periodTo}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function currentMonthPeriod(now: Date = new Date()): string {
  return wibDateOnly(now).slice(0, 7);
}

export function currentPeriodRange(
  frequency: ReportFrequency,
  now: Date = new Date(),
): DateOnlyRange {
  const today = currentWibDate(now);

  if (frequency === "DAILY") {
    return { from: today, to: today };
  }

  if (frequency === "WEEKLY") {
    const day = dateOnlyToUtc(today).getUTCDay();
    const mondayOffset = (day + 6) % 7;
    const from = addDays(today, -mondayOffset);

    return { from, to: addDays(from, 6) };
  }

  const period = today.slice(0, 7);
  const lastDay = new Date(
    Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0),
  ).getUTCDate();

  return { from: `${period}-01`, to: `${period}-${String(lastDay).padStart(2, "0")}` };
}

export function applySchedulePeriodFilters(
  reportType: ReportType,
  filters: Record<string, unknown>,
  frequency: ReportFrequency,
  now: Date = new Date(),
): Record<string, unknown> {
  const next = { ...filters };
  const range = currentPeriodRange(frequency, now);

  if (reportType === "FINANCE_SUMMARY") {
    const month = currentMonthPeriod(now);
    next.periodFrom = month;
    next.periodTo = month;
  } else if (
    reportType === "WORSHIP_ATTENDANCE" ||
    reportType === "EVENTS" ||
    reportType === "ADMINISTRATION" ||
    reportType === "FINANCE_TRANSACTIONS" ||
    reportType === "FINANCE_TRANSFERS"
  ) {
    next.dateFrom = range.from;
    next.dateTo = range.to;
  }

  return next;
}

export function parseTimeOfDay(value: string): { hour: number; minute: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);

  if (!match) {
    throw new ApiError(422, "REPORT_FILTER_INVALID", "Waktu tidak valid.");
  }

  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function timeOfDayToDate(value: string): Date {
  const { hour, minute } = parseTimeOfDay(value);
  return new Date(Date.UTC(1970, 0, 1, hour, minute));
}

export function formatTimeOfDay(value: Date): string {
  return value.toISOString().slice(11, 16);
}

export function computeNextRunAt(input: {
  frequency: ReportFrequency;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
  timeOfDay: string;
  now?: Date;
}): Date {
  const now = input.now ?? new Date();
  const { hour, minute } = parseTimeOfDay(input.timeOfDay);
  const wall = new Date(now.getTime() + WIB_OFFSET_MS);
  const year = wall.getUTCFullYear();
  const month = wall.getUTCMonth();
  const date = wall.getUTCDate();
  const weekday = wall.getUTCDay();

  const candidate = (candidateYear: number, candidateMonth: number, candidateDay: number) =>
    new Date(Date.UTC(candidateYear, candidateMonth, candidateDay, hour - 7, minute));

  if (input.frequency === "DAILY") {
    let next = candidate(year, month, date);
    if (next <= now) {
      next = candidate(year, month, date + 1);
    }
    return next;
  }

  if (input.frequency === "WEEKLY") {
    const target = input.dayOfWeek ?? 1;
    let delta = (target - weekday + 7) % 7;
    let next = candidate(year, month, date + delta);

    if (next <= now) {
      delta += 7;
      next = candidate(year, month, date + delta);
    }

    return next;
  }

  const targetDay = input.dayOfMonth ?? 1;
  let next = candidate(year, month, targetDay);

  if (next <= now) {
    next = candidate(year, month + 1, targetDay);
  }

  return next;
}

export function formatRupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(value)}`;
}

export function formatFilterLabel(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "boolean") {
    return value ? "Ya" : "Tidak";
  }

  return String(value);
}

export function safeSpreadsheetCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function csvCell(value: unknown): string {
  const text = safeSpreadsheetCell(value);

  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function hashFilters(filters: Record<string, unknown>): string {
  const stable = Object.keys(filters)
    .sort()
    .map((key) => [key, filters[key]]);

  return createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

const REPORT_FILE_NAMES: Record<ReportType, string> = {
  MEMBERS: "Daftar-Anggota",
  FAMILIES: "Daftar-Keluarga",
  MINISTRIES: "Keanggotaan-Komisi",
  WORSHIP_ATTENDANCE: "Rekap-Ibadah",
  EVENTS: "Rekap-Event",
  ADMINISTRATION: "Rekap-Administrasi",
  FINANCE_SUMMARY: "Ringkasan-Keuangan",
  FINANCE_TRANSACTIONS: "Transaksi-Keuangan",
  FINANCE_TRANSFERS: "Transfer-Keuangan",
};

export function reportFilename(
  reportType: ReportType,
  createdAt: Date,
  extension: string,
): string {
  return `${REPORT_FILE_NAMES[reportType]}-${wibDateOnly(createdAt).replaceAll("-", "")}.${extension}`;
}

export function reportStorageKey(
  runId: string,
  createdAt: Date = new Date(),
): string {
  const date = wibDateOnly(createdAt);
  return `reports/${date.slice(0, 4)}/${date.slice(5, 7)}/${runId}`;
}

export function fileExtension(format: "PDF" | "XLSX" | "CSV"): string {
  return format.toLowerCase();
}
