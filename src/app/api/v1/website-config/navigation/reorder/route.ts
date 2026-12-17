import { withApi } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { navigationReorderSchema } from "@/modules/website-config/schemas";
import { reorderNavigation } from "@/modules/website-config/service";

export const PUT = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, navigationReorderSchema);

  return successResponse(await reorderNavigation(session, input, requestId), {
    requestId,
  });
});

export const GET = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "PUT"),
);
export const POST = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "PUT"),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "PUT"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "PUT"),
);
