import { withApi } from "@/lib/api/handler";
import { parseQuery } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { requireSession } from "@/modules/auth/session";
import { contactListQuerySchema } from "@/modules/contact/schemas";
import { listContactMessages } from "@/modules/contact/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseQuery(request, contactListQuerySchema);
  const result = await listContactMessages(session, query);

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
