import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse } from "@/lib/api/responses";
import { requireSession } from "@/modules/auth/session";
import { parseMonitoringQuery } from "@/modules/monitoring/http";
import { monitoringExportQuerySchema } from "@/modules/monitoring/schemas";
import { exportMonitoringErrors } from "@/modules/monitoring/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const format = new URL(request.url).searchParams.get("format");

  if (!format || !["csv", "xlsx", "CSV", "XLSX"].includes(format)) {
    throw new ApiError(
      422,
      "MONITORING_FORMAT_INVALID",
      "Format export harus CSV atau XLSX.",
    );
  }

  const query = parseMonitoringQuery(
    request,
    monitoringExportQuerySchema,
    "MONITORING_FILTER_INVALID",
    "Filter export monitoring tidak valid.",
  );
  const result = await exportMonitoringErrors(session, query, requestId);
  const headers = new Headers({
    "content-type": result.contentType,
    "content-disposition": `attachment; filename="${result.filename}"`,
    "cache-control": "no-store",
    "x-request-id": requestId,
  });

  return new Response(new Uint8Array(result.buffer), {
    status: 200,
    headers,
  });
});

export const POST = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId),
);
