import { withApiContext } from "@/lib/api/handler";
import { getClientIp } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { getPublicDocument } from "@/modules/documents/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const GET = withApiContext<Context>(async (request, context, requestId) => {
  const { id } = await context.params;

  return successResponse(
    await getPublicDocument(id, getClientIp(request)),
    { requestId },
  );
});

export const POST = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const PATCH = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET"),
);
export const DELETE = withApiContext<Context>(
  async (_request, _context, requestId) =>
    methodNotAllowedResponse(requestId, "GET"),
);
