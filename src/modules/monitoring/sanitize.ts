import { createHash } from "node:crypto";
import {
  MAX_CONTEXT_BYTES,
  MAX_CONTEXT_VALUE_LENGTH,
  MAX_ERROR_ACTOR_LABEL_LENGTH,
  MAX_ERROR_CODE_LENGTH,
  MAX_ERROR_MESSAGE_LENGTH,
  MAX_ERROR_MODULE_LENGTH,
  MAX_ERROR_REQUEST_ID_LENGTH,
  MAX_ERROR_STACK_LENGTH,
  UNKNOWN_MODULE,
  type MonitoringContextKey,
} from "./constants";

const ALLOWED_CONTEXT_KEYS = new Set<string>([
  "route",
  "method",
  "statusCode",
  "errorCode",
  "module",
  "requestId",
  "release",
  "durationMs",
]);

const NUMERIC_CONTEXT_KEYS = new Set<string>(["statusCode", "durationMs"]);

const SENSITIVE_KEY_VALUE_PATTERN =
  /(\b(?:password|passwd|secret|token|authorization|cookie)\b["']?\s*[:=]\s*)(?:(?:Bearer|Basic)\s+[^\s,;&}\]]+|"[^"]*"|'[^']*'|[^\s,;&}\]]+)/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const URL_QUERY_FRAGMENT_PATTERN =
  /((?:https?:\/\/|\/)[^\s?#"'`<>()]*)[?#][^\s"'`<>()]*/gi;
const BARE_QUERY_PARAM_PATTERN = /(?:\?|&)[A-Za-z0-9_.~-]+=[^\s"'`<>()]*/g;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const NIK_PATTERN = /(?<![A-Za-z0-9])\d{16}(?![A-Za-z0-9])/g;
const PHONE_PATTERN =
  /(?<![A-Za-z0-9])(?:\+62|62|0)8(?:[\s-]?\d){7,11}(?![A-Za-z0-9])/g;
const NUMBER_PATTERN = /(?<![A-Za-z0-9-])\d{10,19}(?![A-Za-z0-9-])/g;

const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const PREFIXED_ID_PATTERN = /\b(?:MBR|FAM|TRX)-\d+\b/gi;
const ISO_TIMESTAMP_PATTERN =
  /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
const TIME_PATTERN = /\b\d{2}:\d{2}:\d{2}\b/g;
const DURATION_PATTERN = /\b\d+(?:\.\d+)?\s?ms\b/gi;
const LONG_NUMBER_PATTERN = /\b\d{6,}\b/g;
const ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,79}$/;
const MODULE_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

const STACK_ABSOLUTE_PREFIXES = [
  /\/var\/task\//g,
  /\/vercel\/path0\//g,
  /\/usr\/src\/app\//g,
  /\/workspace\//g,
  /\/app\//g,
  /\/home\/[^/\s)]+\/[^/\s)]+\//g,
  /\/Users\/[^/\s)]+\/[^/\s)]+\//g,
  /[A-Za-z]:\\(?:Users\\[^\\\s)]+\\)?[^\\\s)]+\\/g,
];

function stripDisallowedControls(value: string, keepWhitespace: boolean): string {
  if (keepWhitespace) {
    return value
      .replace(/\u0000/g, "")
      .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ");
  }

  return value.replace(/[\u0000-\u001f\u007f]/g, " ");
}

function stripQueryAndFragment(value: string): string {
  return value
    .replace(URL_QUERY_FRAGMENT_PATTERN, "$1")
    .replace(BARE_QUERY_PARAM_PATTERN, "");
}

function redactSensitive(value: string): string {
  return value
    .replace(SENSITIVE_KEY_VALUE_PATTERN, "$1[REDACTED]")
    .replace(BEARER_PATTERN, "Bearer [REDACTED]")
    .replace(JWT_PATTERN, "[REDACTED]")
    .replace(URL_QUERY_FRAGMENT_PATTERN, "$1")
    .replace(BARE_QUERY_PARAM_PATTERN, "")
    .replace(EMAIL_PATTERN, "[EMAIL]")
    .replace(NIK_PATTERN, "[NIK]")
    .replace(PHONE_PATTERN, "[PHONE]")
    .replace(NUMBER_PATTERN, "[NUMBER]");
}

export function sanitizeText(value: string): string {
  try {
    return stripDisallowedControls(redactSensitive(value), false)
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return "[REDACTED]";
  }
}

export function sanitizeMessage(value: string): string {
  const sanitized = sanitizeText(value);
  const remainder = sanitized
    .replace(/\[(?:EMAIL|NIK|PHONE|NUMBER|REDACTED)\]/g, "")
    .replace(/[\s,.;:()\-]+/g, "");

  if (!sanitized || !remainder) {
    return "[REDACTED]";
  }

  return sanitized.slice(0, MAX_ERROR_MESSAGE_LENGTH);
}

function relativizeStackPaths(value: string): string {
  let result = value.replace(/file:\/\/\//g, "/");

  for (const pattern of STACK_ABSOLUTE_PREFIXES) {
    result = result.replace(pattern, "");
  }

  return result;
}

export function sanitizeStackTrace(value: string | null | undefined): {
  stackTrace: string | null;
  stackTruncated: boolean;
} {
  if (!value) {
    return { stackTrace: null, stackTruncated: false };
  }

  try {
    const cleaned = stripDisallowedControls(
      redactSensitive(value),
      true,
    ).replace(/[ \t]+$/gm, "");
    const normalized = relativizeStackPaths(cleaned).trim();
    const truncated =
      value.length > MAX_ERROR_STACK_LENGTH ||
      normalized.length > MAX_ERROR_STACK_LENGTH;
    const stackTrace = normalized.slice(0, MAX_ERROR_STACK_LENGTH);

    return {
      stackTrace: stackTrace || null,
      stackTruncated: truncated,
    };
  } catch {
    return { stackTrace: "[REDACTED]", stackTruncated: false };
  }
}

export function sanitizeContext(
  input: Record<string, unknown> | null | undefined,
): Record<string, string | number> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  try {
    const result: Record<string, string | number> = {};

    for (const [key, raw] of Object.entries(input)) {
      if (!ALLOWED_CONTEXT_KEYS.has(key) || raw === null || raw === undefined) {
        continue;
      }

      if (NUMERIC_CONTEXT_KEYS.has(key)) {
        const numeric =
          typeof raw === "number"
            ? raw
            : typeof raw === "string" && raw.trim() !== ""
              ? Number(raw)
              : Number.NaN;

        if (Number.isFinite(numeric)) {
          result[key] = numeric;
        }
        continue;
      }

      if (typeof raw === "string") {
        result[key] = sanitizeText(raw).slice(0, MAX_CONTEXT_VALUE_LENGTH);
      } else if (typeof raw === "number" && Number.isFinite(raw)) {
        result[key] = String(raw).slice(0, MAX_CONTEXT_VALUE_LENGTH);
      } else if (typeof raw === "boolean") {
        result[key] = String(raw);
      }
    }

    const keys = Object.keys(result);

    while (
      keys.length > 0 &&
      Buffer.byteLength(JSON.stringify(result), "utf8") > MAX_CONTEXT_BYTES
    ) {
      const key = keys.pop();
      if (key) delete result[key];
    }

    return result;
  } catch {
    return {};
  }
}

export function sanitizeActorLabel(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }

  const sanitized = sanitizeText(value).slice(0, MAX_ERROR_ACTOR_LABEL_LENGTH);

  return sanitized || null;
}

export function sanitizeRequestId(
  value: string | null | undefined,
): string | null {
  if (!value) {
    return null;
  }

  const sanitized = stripDisallowedControls(value, false)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ERROR_REQUEST_ID_LENGTH);

  return sanitized || null;
}

export function normalizeErrorCode(value: string | null | undefined): string {
  const normalized = value?.trim().toUpperCase() ?? "";

  return ERROR_CODE_PATTERN.test(normalized)
    ? normalized
    : "INTERNAL_SERVER_ERROR";
}

export function normalizeModule(value: string | null | undefined): string {
  const normalized = value?.trim().toLowerCase().slice(0, MAX_ERROR_MODULE_LENGTH) ?? "";

  if (normalized === UNKNOWN_MODULE) {
    return UNKNOWN_MODULE;
  }

  return MODULE_PATTERN.test(normalized) ? normalized : UNKNOWN_MODULE;
}

export function normalizeFingerprintMessage(value: string): string {
  const normalized = stripQueryAndFragment(
    value
      .replace(UUID_PATTERN, "{uuid}")
      .replace(PREFIXED_ID_PATTERN, "{id}")
      .replace(ISO_TIMESTAMP_PATTERN, "{timestamp}")
      .replace(TIME_PATTERN, "{timestamp}")
      .replace(DURATION_PATTERN, "{number}ms")
      .replace(LONG_NUMBER_PATTERN, "{number}"),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);

  return normalized || "[REDACTED]";
}

export function extractTopStackFrame(
  stackTrace: string | null | undefined,
): string {
  if (!stackTrace) {
    return "";
  }

  for (const rawLine of stackTrace.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || !/\bat\s/.test(line)) {
      continue;
    }

    if (line.includes("node_modules") || /\bnode:/.test(line)) {
      continue;
    }

    const location = line.match(/(?:\(|\s)([^()\s]+?:\d+:\d+)\)?$/);

    if (location?.[1]) {
      return location[1].slice(0, 500);
    }
  }

  return "";
}

export function createFingerprint(input: {
  module: string;
  errorCode: string;
  message: string;
  stackTrace?: string | null;
}): string {
  const normalizedMessage = normalizeFingerprintMessage(input.message);
  const topFrame = extractTopStackFrame(input.stackTrace);
  const raw = `${input.module}|${input.errorCode}|${normalizedMessage}|${topFrame}`;

  return createHash("sha256").update(raw).digest("hex");
}

export function isErrorCodeValid(value: string): boolean {
  return value.length <= MAX_ERROR_CODE_LENGTH && ERROR_CODE_PATTERN.test(value);
}

export function typeContextKey(key: string): MonitoringContextKey | null {
  return ALLOWED_CONTEXT_KEYS.has(key) ? (key as MonitoringContextKey) : null;
}
