import { withApi } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { settingsUpdateSchema } from "@/modules/website-config/schemas";
import {
  getWebsiteSettings,
  updateWebsiteSettings,
} from "@/modules/website-config/service";

export const GET = withApi(async (_request, requestId) => {
  const session = await requireSession();
  return successResponse(await getWebsiteSettings(session), { requestId });
});

export const PATCH = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseJson(request, settingsUpdateSchema);

  return successResponse(await updateWebsiteSettings(session, input, requestId), {
    requestId,
  });
});

export const POST = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PATCH"),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PATCH"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "GET, PATCH"),
);
