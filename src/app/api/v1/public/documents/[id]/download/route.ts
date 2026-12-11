import { NextResponse } from "next/server";
import { withApiContext } from "@/lib/api/handler";
import { getClientIp } from "@/lib/api/request";
import { methodNotAllowedResponse } from "@/lib/api/responses";
import { getPublicDocumentDownload } from "@/modules/documents/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const GET = withApiContext<Context>(async (request, context, requestId) => {
  const { id } = await context.params;
  const result = await getPublicDocumentDownload(id, getClientIp(request));
  const response = NextResponse.redirect(result.url, 302);

  response.headers.set("cache-control", "private, no-store");
  response.headers.set("referrer-policy", "no-referrer");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("x-request-id", requestId);

  return response;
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
