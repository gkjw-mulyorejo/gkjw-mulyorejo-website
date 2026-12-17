import { withApiContext } from "@/lib/api/handler";
import { validationErrorFromZod } from "@/lib/api/validation";
import { ApiError } from "@/lib/api/errors";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { contentMediaFormSchema } from "@/modules/content/schemas";
import { uploadContentMedia } from "@/modules/content/service";

type Context = { params: Promise<{ id: string }> };

export const POST = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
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

    const parsed = contentMediaFormSchema.safeParse({
      altText: String(form.get("altText") ?? ""),
      caption: form.get("caption"),
      isCover: form.get("isCover"),
      containsChild: form.get("containsChild"),
      consentConfirmed: form.get("consentConfirmed"),
      sortOrder: form.get("sortOrder") ?? 0,
    });

    if (!parsed.success) {
      throw validationErrorFromZod(parsed.error);
    }

    const media = await uploadContentMedia(
      session,
      id,
      file,
      parsed.data,
      requestId,
    );

    return successResponse(media, { status: 201, requestId });
  },
);

export const GET = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PATCH = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const DELETE = withApiContext<Context>(
  async (_request, _context, requestId) =>
    methodNotAllowedResponse(requestId, "POST"),
);
