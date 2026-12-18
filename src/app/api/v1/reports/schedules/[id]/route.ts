import { withApiContext } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { parseReportingBody } from "@/modules/reporting/http";
import {
  reportScheduleUpdateSchema,
  type ReportScheduleUpdateInput,
} from "@/modules/reporting/schemas";
import { updateReportSchedule } from "@/modules/reporting/service";

type Context = {
  params: Promise<{ id: string }>;
};

export const PATCH = withApiContext<Context>(
  async (request, context, requestId) => {
    assertTrustedOrigin(request);
    await assertCsrf(request);

    const session = await requireSession();
    const { id } = await context.params;
    const input = await parseReportingBody<ReportScheduleUpdateInput>(
      request,
      reportScheduleUpdateSchema,
    );
    const schedule = await updateReportSchedule(
      session,
      id,
      input,
      requestId,
    );

    return successResponse(schedule, { requestId });
  },
);

export const GET = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH"),
);
export const POST = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH"),
);
export const PUT = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH"),
);
export const DELETE = withApiContext<Context>(async (_request, _context, requestId) =>
  methodNotAllowedResponse(requestId, "PATCH"),
);
