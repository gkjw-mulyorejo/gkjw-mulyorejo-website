export const REPORT_TYPES = [
  "MEMBERS",
  "FAMILIES",
  "MINISTRIES",
  "WORSHIP_ATTENDANCE",
  "EVENTS",
  "ADMINISTRATION",
  "FINANCE_SUMMARY",
  "FINANCE_TRANSACTIONS",
  "FINANCE_TRANSFERS",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_FORMATS = ["PDF", "XLSX", "CSV"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const REPORT_FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

export const REPORT_RUN_STATUSES = [
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
] as const;
export type ReportRunStatus = (typeof REPORT_RUN_STATUSES)[number];

export const MAX_PREVIEW_ROWS = 50;
export const MAX_EXPORT_ROWS = 50_000;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_GENERATION_MS = 30_000;
export const MAX_RANGE_YEARS = 5;
export const MAX_FINANCE_PERIOD_MONTHS = 24;
export const MAX_ACTIVE_SCHEDULES = 20;
export const FILE_RETENTION_DAYS = 90;
export const RUN_RETENTION_DAYS = 365;
export const RUNNING_STALE_MS = 10 * 60 * 1000;
export const SIGNED_URL_MINUTES = 15;
export const STORAGE_BUCKET = "private-reports";
export const WIB_TIMEZONE = "Asia/Jakarta";
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DEFAULT_CHURCH_NAME = "GKJW Jemaat Mulyorejo";
export const ANONYMOUS_REPORT_ACTOR = "Sistem";
