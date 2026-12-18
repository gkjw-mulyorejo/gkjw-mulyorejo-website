import type {
  ApiErrorDetail,
  ApiErrorPayload,
  ApiMeta,
  ApiSuccessPayload,
} from "@/types/api";

const CSRF_COOKIE = "gkjw_csrf";
const CSRF_HEADER = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

type JsonBody = Record<string, unknown> | unknown[];

export type ApiFetchOptions = Omit<RequestInit, "body"> & {
  body?: BodyInit | JsonBody;
};

export type ApiResult<T> = {
  data: T;
  meta?: ApiMeta;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];
  readonly requestId?: string;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  }) {
    super(input.message);
    this.name = "ApiClientError";
    this.status = input.status;
    this.code = input.code;
    this.details = input.details;
    this.requestId = input.requestId;
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }

  const prefix = `${name}=`;

  for (const part of document.cookie.split(";")) {
    const entry = part.trim();

    if (entry.startsWith(prefix)) {
      return decodeURIComponent(entry.slice(prefix.length));
    }
  }

  return undefined;
}

function isBinaryBody(body: BodyInit | JsonBody): body is BodyInit {
  return (
    typeof body === "string" ||
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof Blob ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  );
}

function isErrorPayload(value: unknown): value is ApiErrorPayload {
  if (!value || typeof value !== "object" || !("error" in value)) {
    return false;
  }

  const error = (value as { error?: unknown }).error;

  return (
    !!error &&
    typeof error === "object" &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<ApiResult<T>> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  let body: BodyInit | undefined = options.body as BodyInit | undefined;

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (options.body !== undefined && !isBinaryBody(options.body)) {
    body = JSON.stringify(options.body);
    headers.set("Content-Type", "application/json");
  }

  if (!SAFE_METHODS.has(method) && !headers.has(CSRF_HEADER)) {
    const csrfToken = readCookie(CSRF_COOKIE);

    if (csrfToken) {
      headers.set(CSRF_HEADER, csrfToken);
    }
  }

  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      method,
      headers,
      body,
      credentials: options.credentials ?? "same-origin",
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
    });
  }

  if (response.status === 204) {
    return { data: undefined as T };
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    if (isErrorPayload(payload)) {
      throw new ApiClientError({
        status: response.status,
        code: payload.error.code,
        message: payload.error.message,
        details: payload.error.details,
        requestId: payload.error.requestId,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: `HTTP_${response.status}`,
      message: "Permintaan tidak dapat diproses. Coba lagi.",
    });
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    !("data" in payload)
  ) {
    throw new ApiClientError({
      status: response.status,
      code: "INVALID_RESPONSE",
      message: "Respons server tidak valid. Coba lagi.",
    });
  }

  return payload as ApiSuccessPayload<T>;
}
