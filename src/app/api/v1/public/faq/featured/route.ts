import { withApi } from "@/lib/api/handler";
import { getClientIp } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { getFeaturedFaqs } from "@/modules/faq/service";

export const GET = withApi(async (request, requestId) => {
  const data = await getFeaturedFaqs(getClientIp(request));

  return successResponse(data, {
    requestId,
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
