import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { parseReportingBody, parseReportingQuery } from "@/modules/reporting/http";
import {
  reportScheduleCreateSchema,
  reportScheduleListQuerySchema,
  type ReportScheduleCreateInput,
} from "@/modules/reporting/schemas";
import {
  createReportSchedule,
  listReportSchedules,
} from "@/modules/reporting/service";

export const GET = withApi(async (request, requestId) => {
  const session = await requireSession();
  const query = parseReportingQuery(request, reportScheduleListQuerySchema);
  const schedules = await listReportSchedules(session, query);

  return successResponse(schedules, { requestId });
});

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseReportingBody<ReportScheduleCreateInput>(
    request,
    reportScheduleCreateSchema,
  );
  const schedule = await createReportSchedule(session, input, requestId);

  return successResponse(schedule, {
    status: 201,
    requestId,
    headers: { location: `/api/v1/reports/schedules/${schedule.id}` },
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
