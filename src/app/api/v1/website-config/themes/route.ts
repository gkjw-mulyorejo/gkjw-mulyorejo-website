import { withApi } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { themeCreateSchema } from "@/modules/website-config/schemas";
import { createTheme, listThemes } from "@/modules/website-config/service";

export const GET = withApi(async (_request, requestId) => {
  const session = await requireSession();
  return successResponse(await listThemes(session), { requestId });
});

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, themeCreateSchema);
  const theme = await createTheme(session, input, requestId);

  return successResponse(theme, {
    status: 201,
    requestId,
    headers: { location: `/api/v1/website-config/themes/${theme.id}` },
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
