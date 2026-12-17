import { withApi } from "@/lib/api/handler";
import { ApiError } from "@/lib/api/errors";
import { parseQuery } from "@/lib/api/request";
import { validationErrorFromZod } from "@/lib/api/validation";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import {
  galleryListQuerySchema,
  galleryUploadFormSchema,
} from "@/modules/gallery/schemas";
import { listGallery, uploadGalleryImage } from "@/modules/gallery/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseQuery(request, galleryListQuerySchema);
  const result = await listGallery(session, query);

  return successResponse(result.data, { requestId, meta: result.meta });
});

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

  const parsed = galleryUploadFormSchema.safeParse({
    title: form.get("title") ?? "",
    slug: form.get("slug") ?? undefined,
    description: form.get("description") ?? undefined,
    documentationDate: form.get("documentationDate") ?? "",
    altText: form.get("altText") ?? "",
    containsChild: form.get("containsChild") ?? undefined,
    consentConfirmed: form.get("consentConfirmed") ?? undefined,
    isPublished: form.get("isPublished") ?? undefined,
    sortOrder: form.get("sortOrder") ?? 0,
  });

  if (!parsed.success) {
    throw validationErrorFromZod(parsed.error);
  }

  const image = await uploadGalleryImage(
    session,
    file,
    parsed.data,
    requestId,
  );

  return successResponse(image, {
    status: 201,
    requestId,
    headers: { location: `/api/v1/gallery/${image.id}` },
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
