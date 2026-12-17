import { withApiContext } from "@/lib/api/handler";
import { parseJson, parseOptionalJson } from "@/lib/api/request";
import {
  methodNotAllowedResponse,
  noContentResponse,
  successResponse,
} from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import {
  galleryDeleteSchema,
  galleryUpdateSchema,
} from "@/modules/gallery/schemas";
import {
  deleteGalleryImage,
  getGalleryImage,
  updateGalleryImage,
} from "@/modules/gallery/service";

type Context = { params: Promise<{ id: string }> };

export const GET = withApiContext<Context>(
  async (_request, context, requestId) => {
    const session = await requireSession();
    const { id } = await context.params;

    return successResponse(await getGalleryImage(session, id), { requestId });
  },
);

export const PATCH = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const input = await parseJson(request, galleryUpdateSchema);

    return successResponse(
      await updateGalleryImage(session, id, input, requestId),
      { requestId },
    );
  },
);

export const DELETE = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const input = await parseOptionalJson(request, galleryDeleteSchema);
    await deleteGalleryImage(session, id, input, requestId);

    return noContentResponse(requestId);
  },
);

export const POST = withApiContext<Context>(
  async (_request, _context, requestId) =>
    methodNotAllowedResponse(requestId, "GET, PATCH, DELETE"),
);
export const PUT = withApiContext<Context>(
  async (_request, _context, requestId) =>
    methodNotAllowedResponse(requestId, "GET, PATCH, DELETE"),
);
