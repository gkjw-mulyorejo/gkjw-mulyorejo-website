import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { requireSession } from "@/modules/auth/session";
import { parseMonitoringQuery } from "@/modules/monitoring/http";
import { monitoringListQuerySchema } from "@/modules/monitoring/schemas";
import { listMonitoringErrorGroups } from "@/modules/monitoring/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseMonitoringQuery(request, monitoringListQuerySchema);
  const result = await listMonitoringErrorGroups(session, query);

  return successResponse(result.data, { requestId, meta: result.meta });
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
