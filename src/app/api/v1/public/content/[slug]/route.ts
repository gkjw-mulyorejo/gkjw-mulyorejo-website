import { withApiContext } from "@/lib/api/handler";
import { getClientIp } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { getPublicContentBySlug } from "@/modules/content/service";

type Context = { params: Promise<{ slug: string }> };

export const GET = withApiContext<Context>(async (request, context, requestId) => {
  const { slug } = await context.params;
  const content = await getPublicContentBySlug(slug, getClientIp(request));

  return successResponse(content, {
    requestId,
    headers: {
      "cache-control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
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
