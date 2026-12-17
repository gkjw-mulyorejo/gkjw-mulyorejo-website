import { withApi } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { footerUpdateSchema } from "@/modules/website-config/schemas";
import { getFooter, updateFooter } from "@/modules/website-config/service";

export const GET = withApi(async (_request, requestId) => {
  const session = await requireSession();
  return successResponse(await getFooter(session), { requestId });
});

export const PUT = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, footerUpdateSchema);

  return successResponse(await updateFooter(session, input, requestId), {
    requestId,
  });
});

export const POST = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PUT"),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PUT"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PUT"),
);
