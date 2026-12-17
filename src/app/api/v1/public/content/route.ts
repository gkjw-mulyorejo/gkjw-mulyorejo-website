import { withApi } from "@/lib/api/handler";
import { getClientIp, parseQuery } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { contentPublicQuerySchema } from "@/modules/content/schemas";
import { getPublicContentList } from "@/modules/content/service";

export const GET = withApi(async (request, requestId) => {
  const query = parseQuery(request, contentPublicQuerySchema);
  const result = await getPublicContentList(query, getClientIp(request));

  return successResponse(result.data, {
    requestId,
    meta: result.meta,
    headers: {
      "cache-control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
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
