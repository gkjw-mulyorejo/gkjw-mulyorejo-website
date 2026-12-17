import { withApiContext } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { requireSession } from "@/modules/auth/session";
import { getMonitoringErrorDetail } from "@/modules/monitoring/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const GET = withApiContext<Context>(async (_request, context, requestId) => {
  const session = await requireSession();
  const { id } = await context.params;
  const result = await getMonitoringErrorDetail(session, id, requestId);

  return successResponse(result, { requestId });
});

export const POST = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const PATCH = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId),
);
export const DELETE = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId),
);
