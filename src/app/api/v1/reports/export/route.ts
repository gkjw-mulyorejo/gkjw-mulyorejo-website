import { after } from "next/server";
import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { parseReportingBody } from "@/modules/reporting/http";
import {
  reportExportSchema,
  type ReportExportInput,
} from "@/modules/reporting/schemas";
import { createReportExport, processReportRun } from "@/modules/reporting/service";

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseReportingBody<ReportExportInput>(
    request,
    reportExportSchema,
  );
  const result = await createReportExport(session, input, requestId);

  after(async () => {
    try {
      await processReportRun(result.runId, { requestId });
    } catch (error) {
      console.error("Reporting background export failed", {
        runId: result.runId,
        requestId,
        error,
      });
    }
  });

  return successResponse(result, { status: 202, requestId });
});

export const GET = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PATCH = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const PUT = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
export const DELETE = withApi(async (_request, requestId) =>
  methodNotAllowedResponse(requestId, "POST"),
);
