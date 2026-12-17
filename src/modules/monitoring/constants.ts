export const MONITORING_SEVERITIES = ["ERROR", "FATAL"] as const;
export type MonitoringSeverity = (typeof MONITORING_SEVERITIES)[number];

export const MONITORING_ENVIRONMENTS = ["production"] as const;
export type MonitoringEnvironment = (typeof MONITORING_ENVIRONMENTS)[number];

export const MONITORING_CONTEXT_KEYS = [
  "route",
  "method",
  "statusCode",
  "errorCode",
  "module",
  "requestId",
  "release",
  "durationMs",
] as const;
export type MonitoringContextKey = (typeof MONITORING_CONTEXT_KEYS)[number];

export const MAX_ERROR_PAYLOAD_BYTES = 64 * 1024;
export const MAX_ERROR_MESSAGE_LENGTH = 2_000;
export const MAX_ERROR_STACK_LENGTH = 20_000;
export const MAX_ERROR_REQUEST_ID_LENGTH = 100;
export const MAX_ERROR_ACTOR_LABEL_LENGTH = 200;
export const MAX_ERROR_MODULE_LENGTH = 40;
export const MAX_ERROR_CODE_LENGTH = 80;
export const MAX_CONTEXT_VALUE_LENGTH = 500;
export const MAX_CONTEXT_BYTES = 4_096;
export const MAX_FILTER_MESSAGE_LENGTH = 100;
export const MAX_EXPORT_ROWS = 10_000;
export const MAX_DATE_RANGE_MS = 7 * 24 * 60 * 60 * 1000;
export const ERROR_RETENTION_DAYS = 90;
export const REPEATED_ERROR_THRESHOLD = 10;
export const REPEATED_ERROR_WINDOW_MS = 60 * 60 * 1000;
export const MAX_GROUPS_PER_QUERY = 200;
export const DEFAULT_ERROR_CODE = "INTERNAL_SERVER_ERROR";
export const UNKNOWN_MODULE = "unknown";
