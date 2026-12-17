export type ErrorGroupLike = {
  fingerprint: string;
  module: string;
  errorCode: string;
  severity: string;
  occurrenceCount: number;
  firstSeenAt: Date;
  lastSeenAt: Date;
  sampleMessage: string;
  sampleId: string;
};

export type ErrorOccurrenceLike = {
  id: string;
  occurredAt: Date;
  severity: string;
  module: string;
  errorCode: string;
  message: string;
  requestId: string | null;
  fingerprint: string;
  stackTrace: string | null;
};

export type ErrorDetailLike = ErrorOccurrenceLike & {
  actorLabel: string | null;
  environment: string;
  context: unknown;
  stackTruncated: boolean;
  stackTrace: string | null;
};

function asContextRecord(context: unknown): Record<string, unknown> {
  if (!context || typeof context !== "object" || Array.isArray(context)) {
    return {};
  }

  return context as Record<string, unknown>;
}

function summarizeContext(context: unknown): Record<string, unknown> {
  const record = asContextRecord(context);
  const summary: Record<string, unknown> = {};

  for (const key of ["route", "method", "statusCode"]) {
    if (key in record) {
      summary[key] = record[key];
    }
  }

  return summary;
}

export function shortFingerprint(fingerprint: string): string {
  return fingerprint.slice(0, 12);
}

export function toErrorGroup(row: ErrorGroupLike) {
  return {
    fingerprint: row.fingerprint,
    module: row.module,
    errorCode: row.errorCode,
    severity: row.severity,
    occurrenceCount: row.occurrenceCount,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    sampleMessage: row.sampleMessage,
    sampleId: row.sampleId,
  };
}

export function toErrorOccurrence(row: ErrorOccurrenceLike) {
  return {
    id: row.id,
    occurredAt: row.occurredAt.toISOString(),
    severity: row.severity,
    module: row.module,
    errorCode: row.errorCode,
    message: row.message,
    requestId: row.requestId,
    fingerprint: shortFingerprint(row.fingerprint),
    stackAvailable: row.stackTrace !== null,
  };
}

export function toErrorDetail(row: ErrorDetailLike, canViewDetail: boolean) {
  return {
    id: row.id,
    occurredAt: row.occurredAt.toISOString(),
    severity: row.severity,
    module: row.module,
    errorCode: row.errorCode,
    message: row.message,
    fingerprint: row.fingerprint,
    requestId: row.requestId,
    actorLabel: row.actorLabel,
    environment: row.environment,
    context: canViewDetail ? asContextRecord(row.context) : summarizeContext(row.context),
    stackTrace: canViewDetail ? row.stackTrace : null,
    stackTruncated: row.stackTruncated,
    stackRestricted: !canViewDetail && row.stackTrace !== null,
  };
}
