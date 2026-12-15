import { withApiContext } from "@/lib/api/handler";
import { parseJson } from "@/lib/api/request";
import {
  methodNotAllowedResponse,
  noContentResponse,
  successResponse,
} from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { contactDeleteSchema } from "@/modules/contact/schemas";
import {
  deleteContactMessage,
  getContactMessage,
} from "@/modules/contact/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const GET = withApiContext<Context>(async (_request, context, requestId) => {
  const session = await requireSession();
  const { id } = await context.params;
  const message = await getContactMessage(session, id, requestId);

  return successResponse(message, { requestId });
});

export const DELETE = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const input = await parseJson(request, contactDeleteSchema);
    await deleteContactMessage(session, id, input, requestId);

    return noContentResponse(requestId);
  },
);

export const POST = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET, DELETE"),
);
export const PATCH = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET, DELETE"),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "GET, DELETE"),
);
