import { withApi } from "@/lib/api/handler";
import { ApiError } from "@/lib/api/errors";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { uploadWebsiteFavicon } from "@/modules/website-config/service";

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    throw new ApiError(422, "VALIDATION_ERROR", "Formulir tidak valid.");
  }

  const file = form.get("file");

  if (!(file instanceof File)) {
    throw new ApiError(422, "VALIDATION_ERROR", "Berkas wajib diunggah.");
  }

  return successResponse(
    await uploadWebsiteFavicon(session, file, requestId),
    { requestId },
  );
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
