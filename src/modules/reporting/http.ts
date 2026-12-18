import type { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { validationErrorFromZod } from "@/lib/api/validation";

export function parseReportingQuery<T>(request: Request, schema: z.ZodType<T>): T {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const result = schema.safeParse(query);

  if (!result.success) {
    const validation = validationErrorFromZod(result.error);

    throw new ApiError(
      422,
      "REPORT_FILTER_INVALID",
      "Filter laporan tidak valid.",
      validation.details,
    );
  }

  return result.data;
}

export async function parseReportingBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    throw new ApiError(422, "VALIDATION_ERROR", "Body JSON tidak valid.");
  }

  const result = schema.safeParse(body);

  if (result.success) {
    return result.data;
  }

  const validation = validationErrorFromZod(result.error);
  const issue = result.error.issues[0];
  const field = issue?.path[0];

  if (field === "reportType") {
    throw new ApiError(
      422,
      "REPORT_TYPE_INVALID",
      "Jenis laporan tidak valid.",
      validation.details,
    );
  }

  if (field === "format") {
    throw new ApiError(
      422,
      "REPORT_FORMAT_INVALID",
      "Format laporan tidak valid.",
      validation.details,
    );
  }

  if (
    field === "filters" ||
    field === "frequency" ||
    field === "dayOfWeek" ||
    field === "dayOfMonth" ||
    field === "timeOfDay"
  ) {
    throw new ApiError(
      422,
      "REPORT_FILTER_INVALID",
      "Filter laporan tidak valid.",
      validation.details,
    );
  }

  throw new ApiError(
    422,
    "VALIDATION_ERROR",
    "Data yang dikirim tidak valid.",
    validation.details,
  );
}
