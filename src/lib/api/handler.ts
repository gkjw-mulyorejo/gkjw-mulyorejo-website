import { after } from "next/server";
import { isApiError } from "./errors";
import { getRequestId, handleApiError } from "./responses";
import { reportUnhandledError } from "@/modules/monitoring/report";

type ApiHandler = (request: Request, requestId: string) => Promise<Response>;

type ApiContextHandler<TContext> = (
  request: Request,
  context: TContext,
  requestId: string,
) => Promise<Response>;

function scheduleErrorReport(
  error: unknown,
  request: Request,
  requestId: string,
): void {
  if (isApiError(error)) {
    return;
  }

  const report = () =>
    reportUnhandledError(error, {
      path: new URL(request.url).pathname,
      method: request.method,
      requestId,
    });

  try {
    after(report);
  } catch {
    void report();
  }
}

export function withApi(
  handler: ApiHandler,
): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const requestId = getRequestId(request);

    try {
      return await handler(request, requestId);
    } catch (error) {
      const response = handleApiError(error, requestId);

      scheduleErrorReport(error, request, requestId);

      return response;
    }
  };
}

export function withApiContext<TContext>(
  handler: ApiContextHandler<TContext>,
): (request: Request, context: TContext) => Promise<Response> {
  return async (request: Request, context: TContext) => {
    const requestId = getRequestId(request);

    try {
      return await handler(request, context, requestId);
    } catch (error) {
      const response = handleApiError(error, requestId);

      scheduleErrorReport(error, request, requestId);

      return response;
    }
  };
}
