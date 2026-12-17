import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import {
  assertMonitoringIngestToken,
  parseMonitoringIngestBody,
} from "@/modules/monitoring/http";
import {
  enforceMonitoringIngestRateLimit,
  ingestMonitoringError,
} from "@/modules/monitoring/service";

export const POST = withApi(async (request, requestId) => {
  const token = assertMonitoringIngestToken(request);

  await enforceMonitoringIngestRateLimit(token);

  const input = await parseMonitoringIngestBody(request);
  const result = await ingestMonitoringError(input);

  return successResponse(result, { status: 202, requestId });
});

export const GET = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
