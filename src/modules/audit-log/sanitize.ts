import { createHash } from "node:crypto";
import type { AuditChangeInput } from "./types";

const METADATA_KEYS = new Set([
  "reason",
  "source",
  "statusFrom",
  "statusTo",
  "changedFieldCount",
  "recipientCount",
  "rowCount",
  "format",
  "fingerprint",
  "backupId",
  "restoreId",
  "nikPresent",
  "nikIncluded",
  "duplicateAcknowledged",
  "candidateCount",
  "direction",
  "churchName",
  "familyId",
  "familyNumber",
  "familyName",
  "headMemberId",
  "newHeadId",
  "previousHeadId",
  "previousHeadRole",
  "memberId",
  "role",
  "activeMemberCount",
  "periodId",
  "positionId",
  "assignmentId",
  "pastorAssignmentId",
  "previousActivePeriodId",
  "previousPeriodId",
  "ministryId",
  "ministryCode",
  "ministryName",
  "categoryId",
  "categoryCode",
  "categoryName",
  "membershipId",
  "activeMinistryCount",
  "code",
  "name",
  "level",
  "maxHolders",
  "isActive",
  "isPublic",
  "sortOrder",
  "holderCount",
  "activeHolderCount",
  "positionCode",
  "positionName",
  "type",
  "startDate",
  "endDate",
  "joinedAt",
  "leftAt",
  "scheduleId",
  "serviceDate",
  "startTime",
  "endTime",
  "status",
  "revisionId",
  "revisionNumber",
  "changedFields",
  "officerId",
  "officerRole",
  "attendanceId",
  "memberCount",
  "guestCount",
  "totalCount",
  "hasAttendance",
  "location",
  "theme",
  "preacherMemberId",
  "reportFrom",
  "reportTo",
  "groupBy",
  "month",
  "filtersHash",
  "frequency",
  "nextRunAt",
  "fileSize",
  "expiresAt",
  "scheduleCount",
  "cancelledCount",
  "completedWithoutAttendance",
  "totalAttendance",
  "averageAttendance",
  "eventId",
  "eventTitle",
  "eventSlug",
  "eventCategory",
  "title",
  "slug",
  "registrationId",
  "participantId",
  "participantStatus",
  "participantCount",
  "activeParticipantCount",
  "cancelledParticipants",
  "notificationsQueued",
  "quota",
  "opensAt",
  "closesAt",
  "startsAt",
  "endsAt",
  "administrationId",
  "administrationNumber",
  "administrationTypeId",
  "administrationTypeCode",
  "requirementId",
  "requirementCode",
  "submissionId",
  "documentId",
  "documentNumber",
  "participantId",
  "participantRole",
  "incompleteCount",
  "documentCount",
  "isHistorical",
  "deathDate",
  "confirmedByName",

  "transactionId",
  "transactionNumber",
  "transactionType",
  "transactionKind",
  "transferId",
  "transferNumber",
  "journalId",
  "journalNumber",
  "accountId",
  "accountCode",
  "accountName",
  "coaAccountId",
  "coaCode",
  "coaName",
  "categoryId",
  "categoryCode",
  "categoryName",
  "periodId",
  "periodYear",
  "periodMonth",
  "openingBalanceId",
  "importBatchId",
  "fileName",
  "fileType",
  "validRows",
  "invalidRows",
  "totalRows",
  "amount",
  "transactionDate",
  "transferDate",
  "fromAccountId",
  "toAccountId",
  "fromAccountCode",
  "toAccountCode",
  "correctionOfId",
  "reportType",
  "dateFrom",
  "dateTo",
  "threshold",
  "reversalOfTransactionId",
  "reason",

  "notificationId",
  "recipientCount",
  "channel",
  "channels",
  "templateId",
  "templateCode",
  "revisionNumber",
  "ruleId",
  "eventType",
  "deliveryLogId",
  "attempts",
  "updated",
  "errorCode",
]);

const SENSITIVE_FIELD_PATTERN =
  /nik|phone|email|address|token|password|secret|authorization/i;

const MAX_METADATA_BYTES = 3800;
const MAX_CHANGE_VALUE_LENGTH = 2000;
const MAX_CHANGE_SUMMARY_LENGTH = 500;

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function toStableValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    return JSON.stringify(value) ?? String(value);
  }

  return String(value);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  const record = value as Record<string, unknown>;

  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

export function hashFilter(filter: Record<string, unknown>): string {
  return sha256(stableStringify(filter));
}

export function sanitizeDescription(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();

  return normalized ? normalized.slice(0, 500) : null;
}

export function sanitizeActorLabel(value: string | null | undefined): string {
  const normalized = value?.replace(/[\u0000-\u001f\u007f]/g, " ").trim();

  return (normalized || "Sistem").slice(0, 200);
}

export function maskIdentifier(identifier: string): string {
  const value = identifier.trim();

  if (!value) {
    return "***";
  }

  const atIndex = value.indexOf("@");

  if (atIndex > 0) {
    const local = value.slice(0, atIndex);
    const domain = value.slice(atIndex + 1);

    return `${local.slice(0, 1)}***@${domain}`.slice(0, 200);
  }

  return `${value.slice(0, 2)}***`.slice(0, 200);
}

export function sanitizeMetadata(input: Record<string, unknown> | undefined): {
  metadata: Record<string, string | number | boolean | null>;
  truncated: boolean;
} {
  const metadata: Record<string, string | number | boolean | null> = {};
  let truncated = false;

  if (!input) {
    return { metadata, truncated };
  }

  for (const key of Object.keys(input)) {
    if (!METADATA_KEYS.has(key)) {
      truncated = true;
    }
  }

  for (const key of METADATA_KEYS) {
    if (!(key in input)) {
      continue;
    }

    const value = input[key];

    if (value === undefined) {
      continue;
    }

    if (value === null) {
      metadata[key] = null;
      continue;
    }

    if (typeof value === "string") {
      const normalized = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
      const slice = normalized.slice(0, 500);

      if (slice.length !== normalized.length) {
        truncated = true;
      }

      metadata[key] = slice;
      continue;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      metadata[key] = value;
      continue;
    }

    const serialized = (JSON.stringify(value) ?? String(value)).slice(0, 500);
    metadata[key] = serialized;
    truncated = true;
  }

  const keys = Object.keys(metadata);

  while (
    keys.length > 0 &&
    Buffer.byteLength(JSON.stringify(metadata), "utf8") > MAX_METADATA_BYTES
  ) {
    const key = keys.pop();
    if (key) {
      delete metadata[key];
    }
    truncated = true;
  }

  return { metadata, truncated };
}

function inferValueType(
  value: unknown,
): "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "JSON" | "NULL" {
  if (value === null || value === undefined) {
    return "NULL";
  }

  if (value instanceof Date) {
    return "DATE";
  }

  if (typeof value === "number") {
    return "NUMBER";
  }

  if (typeof value === "boolean") {
    return "BOOLEAN";
  }

  if (typeof value === "object") {
    return "JSON";
  }

  return "TEXT";
}

function changeValue(
  value: unknown,
): { text: string | null; hash: string | null } {
  if (value === null || value === undefined) {
    return { text: null, hash: null };
  }

  const text = toStableValue(value);

  if (text.length <= MAX_CHANGE_VALUE_LENGTH) {
    return { text, hash: null };
  }

  return {
    text: `${text.slice(0, MAX_CHANGE_SUMMARY_LENGTH)}…`,
    hash: sha256(text),
  };
}

export function sanitizeChanges(
  changes: AuditChangeInput[] | undefined,
): Array<{
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  isSensitive: boolean;
  valueType: string;
  valueHash: string | null;
}> {
  if (!changes?.length) {
    return [];
  }

  if (changes.length > 100) {
    throw new Error("Audit log maksimal 100 perubahan field.");
  }

  return changes.map((change) => {
    const fieldName = change.fieldName.trim();

    if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/.test(fieldName)) {
      throw new Error(`Field audit tidak valid: ${fieldName}`);
    }

    const sensitive =
      Boolean(change.sensitive) || SENSITIVE_FIELD_PATTERN.test(fieldName);
    const oldValue = changeValue(change.oldValue);
    const newValue = changeValue(change.newValue);
    const valueHash =
      change.valueType === "JSON"
        ? sha256(toStableValue(change.newValue ?? change.oldValue))
        : (newValue.hash ?? oldValue.hash);
    const sensitiveHash =
      sensitive && (oldValue.text !== null || newValue.text !== null)
        ? sha256(`${oldValue.text ?? ""}|${newValue.text ?? ""}`)
        : null;

    return {
      fieldName,
      oldValue: sensitive ? null : oldValue.text,
      newValue: sensitive ? null : newValue.text,
      isSensitive: sensitive,
      valueType: change.valueType ?? inferValueType(change.newValue ?? change.oldValue),
      valueHash: sensitiveHash ?? valueHash,
    };
  });
}
