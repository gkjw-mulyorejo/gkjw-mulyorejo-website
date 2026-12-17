import { withApi } from "@/lib/api/handler";
import { parseJson, parseQuery } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { navigationCreateSchema, navigationListQuerySchema } from "@/modules/website-config/schemas";
import { createNavigation, listNavigation } from "@/modules/website-config/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseQuery(request, navigationListQuerySchema);
  const data = await listNavigation(session, query);

  return successResponse(data, { requestId });
});

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, navigationCreateSchema);
  const item = await createNavigation(session, input, requestId);

  return successResponse(item, {
    status: 201,
    requestId,
    headers: { location: `/api/v1/website-config/navigation/${item.id}` },
  });
});

export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, POST"),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, POST"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, POST"),
);
