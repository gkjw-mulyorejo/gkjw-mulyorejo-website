import { withApiContext } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { faqRestoreSchema } from "@/modules/faq/schemas";
import { restoreFaqRevision } from "@/modules/faq/service";

type Context = {
  params: Promise<{ id: string; revisionId: string }>;
};

export const POST = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id, revisionId } = await context.params;
    const input = await parseJson(request, faqRestoreSchema);

    return successResponse(
      await restoreFaqRevision(session, id, revisionId, input, requestId),
      { requestId },
    );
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
