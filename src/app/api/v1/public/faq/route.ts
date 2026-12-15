import { withApi } from "@/lib/api/handler";
import { getClientIp, parseQuery } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { faqPublicQuerySchema } from "@/modules/faq/schemas";
import { getPublicFaqs } from "@/modules/faq/service";

export const GET = withApi(async (request, requestId) => {
  const query = parseQuery(request, faqPublicQuerySchema);
  const result = await getPublicFaqs(query, getClientIp(request));

  return successResponse(result.data, {
    requestId,
    meta: result.meta,
    headers: {
      "cache-control": "public, s-maxage=300, stale-while-revalidate=600",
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
