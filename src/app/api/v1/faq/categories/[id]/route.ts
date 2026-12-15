import { withApiContext } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import {
  methodNotAllowedResponse,
  noContentResponse,
  successResponse,
} from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { faqCategoryUpdateSchema } from "@/modules/faq/schemas";
import {
  deleteFaqCategory,
  updateFaqCategory,
} from "@/modules/faq/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const PATCH = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const input = await parseJson(request, faqCategoryUpdateSchema);
    const category = await updateFaqCategory(session, id, input, requestId);

    return successResponse(category, { requestId });
  },
);

export const DELETE = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    await deleteFaqCategory(session, id, requestId);

    return noContentResponse(requestId);
  },
);

export const GET = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH, DELETE"),
);
export const POST = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH, DELETE"),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH, DELETE"),
);
