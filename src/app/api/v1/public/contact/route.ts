import { withApi } from "@/lib/api/handler";
import { getClientIp, parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { contactPublicInputSchema } from "@/modules/contact/schemas";
import { submitPublicContact } from "@/modules/contact/service";

export const POST = withApi(async (request, requestId) => {
  const input = await parseJson(request, contactPublicInputSchema);
  const userAgent =
    request.headers.get("user-agent")?.trim().slice(0, 500) || null;
  const idempotencyKey =
    request.headers.get("idempotency-key")?.trim().slice(0, 64) || null;

  const result = await submitPublicContact(input, {
    ip: getClientIp(request),
    userAgent,
    idempotencyKey,
    requestId,
  });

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
