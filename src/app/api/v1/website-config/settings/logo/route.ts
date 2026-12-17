import { withApi } from "@/lib/api/handler";
import { ApiError } from "@/lib/api/errors";
import { validationErrorFromZod } from "@/lib/api/validation";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { logoUploadFormSchema } from "@/modules/website-config/schemas";
import { uploadWebsiteLogo } from "@/modules/website-config/service";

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

  const parsed = logoUploadFormSchema.safeParse({
    altText: String(form.get("altText") ?? ""),
  });

  if (!parsed.success) {
    throw validationErrorFromZod(parsed.error);
  }

  return successResponse(
    await uploadWebsiteLogo(session, file, parsed.data, requestId),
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
