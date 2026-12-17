import { withApi } from "@/lib/api/handler";
import { parseJson, parseQuery } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import {
  contentCategoryCreateSchema,
  contentCategoryListQuerySchema,
} from "@/modules/content/schemas";
import {
  createContentCategory,
  listContentCategories,
} from "@/modules/content/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseQuery(request, contentCategoryListQuerySchema);
  const result = await listContentCategories(session, query);

  return successResponse(result.data, { requestId, meta: result.meta });
});

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, contentCategoryCreateSchema);
  const category = await createContentCategory(session, input, requestId);

  return successResponse(category, {
    status: 201,
    requestId,
    headers: { location: `/api/v1/content/categories/${category.id}` },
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
