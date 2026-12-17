import { timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import { ApiError, type ApiErrorCode } from "@/lib/api/errors";
import { validationErrorFromZod } from "@/lib/api/validation";
import { env } from "@/lib/env";
import { MAX_ERROR_PAYLOAD_BYTES } from "./constants";
import {
  monitoringIngestSchema,
  type MonitoringIngestInput,
} from "./schemas";

export function parseMonitoringQuery<T>(
  request: Request,
  schema: z.ZodType<T>,
  errorCode: ApiErrorCode = "MONITORING_FILTER_INVALID",
  message = "Filter monitoring tidak valid.",
): T {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const result = schema.safeParse(query);

  if (!result.success) {
    const validation = validationErrorFromZod(result.error);

    throw new ApiError(422, errorCode, message, validation.details);
  }

  return result.data;
}

export function assertMonitoringIngestToken(request: Request): string {
  const token = request.headers.get("x-monitoring-token") ?? "";
  const expected = env.MONITORING_INGEST_TOKEN;
  const actualBuffer = Buffer.from(token);
  const expectedBuffer = Buffer.from(expected);

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new ApiError(
      401,
      "MONITORING_INGEST_UNAUTHORIZED",
      "Token ingest monitoring tidak valid.",
    );
  }

  return token;
}

export async function parseMonitoringIngestBody(
  request: Request,
): Promise<MonitoringIngestInput> {
  const contentLength = request.headers.get("content-length");
  const declaredLength = contentLength ? Number(contentLength) : Number.NaN;

  if (Number.isFinite(declaredLength) && declaredLength > MAX_ERROR_PAYLOAD_BYTES) {
    throw new ApiError(
      413,
      "MONITORING_PAYLOAD_TOO_LARGE",
      "Payload monitoring melebihi 64 KB.",
    );
  }

  const text = await request.text();

  if (Buffer.byteLength(text, "utf8") > MAX_ERROR_PAYLOAD_BYTES) {
    throw new ApiError(
      413,
      "MONITORING_PAYLOAD_TOO_LARGE",
      "Payload monitoring melebihi 64 KB.",
    );
  }

  let body: unknown;

  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(422, "VALIDATION_ERROR", "Body JSON tidak valid.");
  }

  const result = monitoringIngestSchema.safeParse(body);

  if (!result.success) {
    const validation = validationErrorFromZod(result.error);
    const hasEnvironmentIssue = result.error.issues.some(
      (issue) => issue.path[0] === "environment",
    );

    if (hasEnvironmentIssue) {
      throw new ApiError(
        422,
        "MONITORING_ENV_INVALID",
        "Environment monitoring tidak valid.",
        validation.details,
      );
    }

    throw validation;
  }

  return result.data;
}
