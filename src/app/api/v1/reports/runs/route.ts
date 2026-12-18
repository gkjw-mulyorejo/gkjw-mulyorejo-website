import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { requireSession } from "@/modules/auth/session";
import { parseReportingQuery } from "@/modules/reporting/http";
import { reportRunListQuerySchema } from "@/modules/reporting/schemas";
import { listReportRuns } from "@/modules/reporting/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseReportingQuery(request, reportRunListQuerySchema);
  const result = await listReportRuns(session, query);

  return successResponse(result.data, { requestId, meta: result.meta });
});

export const POST = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
