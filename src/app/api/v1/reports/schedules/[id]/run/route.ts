import { after } from "next/server";
import { withApiContext } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import {
  processReportRun,
  runReportScheduleNow,
} from "@/modules/reporting/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const POST = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const result = await runReportScheduleNow(session, id, requestId);

    after(async () => {
      try {
        await processReportRun(result.runId, { requestId });
      } catch (error) {
        console.error("Reporting scheduled run failed", {
          runId: result.runId,
          requestId,
          error,
        });
      }
    });

    return successResponse(result, { status: 202, requestId });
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
export const DELETE = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
