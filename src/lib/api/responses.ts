import { NextResponse } from "next/server";
import { ApiError, isApiError } from "./errors";

type SuccessOptions = {
  status?: number;
  requestId?: string;
  meta?: Record<string, unknown>;
  headers?: HeadersInit;
};

type SuccessBody<T> = {
  data: T;
  meta?: Record<string, unknown>;
};

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function getRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id");

  if (incoming && REQUEST_ID_PATTERN.test(incoming)) {
    return incoming;
  }

  return `req_${globalThis.crypto.randomUUID()}`;
}

export function successResponse<T>(data: T, options: SuccessOptions = {}): NextResponse {
  const requestId = options.requestId ?? `req_${globalThis.crypto.randomUUID()}`;
  const body: SuccessBody<T> = { data };

  if (options.meta) {
    body.meta = options.meta;
  }

  const headers = new Headers(options.headers);
  headers.set("x-request-id", requestId);

  if (!headers.has("cache-control")) {
    headers.set("cache-control", "no-store");
  }

  return NextResponse.json(body, {
    status: options.status ?? 200,
    headers,
  });
}

export function noContentResponse(requestId: string): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "x-request-id": requestId,
      "cache-control": "no-store",
    },
  });
}

export function methodNotAllowedResponse(
  requestId: string,
  allow = "GET",
): NextResponse {
  return errorResponse(
    new ApiError(405, "METHOD_NOT_ALLOWED", "Method tidak diizinkan."),
    requestId,
    { headers: { allow } },
  );
}

export function errorResponse(
  error: ApiError,
  requestId: string,
  options: { headers?: HeadersInit } = {},
): NextResponse {
  const body = {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
      requestId,
    },
  };

  const headers = new Headers(error.headers);
  const extraHeaders = new Headers(options.headers);

  for (const [name, value] of extraHeaders.entries()) {
    headers.set(name, value);
  }

  headers.set("x-request-id", requestId);
  headers.set("cache-control", "no-store");

  return NextResponse.json(body, {
    status: error.status,
    headers,
  });
}

export function handleApiError(error: unknown, requestId: string): NextResponse {
  if (isApiError(error)) {
    return errorResponse(error, requestId);
  }

  console.error("Unhandled API error", { requestId, error });

  return errorResponse(
    new ApiError(500, "INTERNAL_ERROR", "Terjadi kesalahan internal."),
    requestId,
  );
}
