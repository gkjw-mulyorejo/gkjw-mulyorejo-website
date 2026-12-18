import { withApi } from "@/lib/api/handler";
import { methodNotAllowedResponse, successResponse } from "@/lib/api/responses";
import { assertCsrf, assertTrustedOrigin } from "@/modules/auth/csrf";
import { requireSession } from "@/modules/auth/session";
import { parseReportingBody } from "@/modules/reporting/http";
import {
  reportPreviewSchema,
  type ReportPreviewInput,
} from "@/modules/reporting/schemas";
import { MAX_PREVIEW_ROWS } from "@/modules/reporting/constants";
import { previewReport } from "@/modules/reporting/service";

export const POST = withApi(async (request, requestId) => {
  assertTrustedOrigin(request);
  await assertCsrf(request);

  const session = await requireSession();
  const input = await parseReportingBody<ReportPreviewInput>(
    request,
    reportPreviewSchema,
  );
  const result = await previewReport(session, input);

  return successResponse(result, {
    requestId,
    meta: { limit: MAX_PREVIEW_ROWS },
  });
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
