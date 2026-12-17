import { withApiContext } from "@/lib/api/handler";
import { ApiError } from "@/lib/api/errors";
import { validationErrorFromZod } from "@/lib/api/validation";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { themeHeroFormSchema } from "@/modules/website-config/schemas";
import { uploadThemeHero } from "@/modules/website-config/service";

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

    const parsed = themeHeroFormSchema.safeParse({
      altText: String(form.get("altText") ?? ""),
    });

    if (!parsed.success) {
      throw validationErrorFromZod(parsed.error);
    }

    const result = await uploadThemeHero(
      session,
      id,
      file,
      parsed.data,
      requestId,
    );

    return successResponse(result, { requestId });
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
