import { env } from "@/lib/env";

const MAX_REPORT_MESSAGE_LENGTH = 10_000;

type ReportContext = {
  path: string;
  method: string;
  requestId: string;
};

function isProductionRuntime(): boolean {
  if (process.env.VERCEL_ENV) {
    return process.env.VERCEL_ENV === "production";
  }

  return env.NODE_ENV === "production";
}

function resolveErrorCode(error: unknown): string {
  if (error instanceof Error && error.name === "ZodError") {
    return "VALIDATION_ERROR";
  }

  const code =
    error && typeof error === "object" && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;

  if (code === "P2002") return "PRISMA_UNIQUE_CONSTRAINT";
  if (code === "P2003") return "PRISMA_FOREIGN_KEY";
  if (code === "P2025") return "PRISMA_NOT_FOUND";

  return "INTERNAL_SERVER_ERROR";
}

function resolveModule(path: string): string {
  const segment = path.split("/").filter(Boolean)[2] ?? "";

  return /^[a-z][a-z0-9_]{1,39}$/i.test(segment)
    ? segment.toLowerCase()
    : "unknown";
}

function normalizePath(path: string): string {
  const [cleanPath] = path.split(/[?#]/);

  return cleanPath || "/";
}

export async function reportUnhandledError(
  error: unknown,
  context: ReportContext,
): Promise<boolean> {
  if (!isProductionRuntime()) {
    return false;
  }

  const route = normalizePath(context.path || "/");

  if (route.startsWith("/api/v1/internal/monitoring/errors")) {
    return false;
  }

  const errorCode = resolveErrorCode(error);
  const moduleName = resolveModule(route);
  const rawMessage = error instanceof Error ? error.message : String(error ?? "");
  const message = rawMessage.slice(0, MAX_REPORT_MESSAGE_LENGTH) || "Unknown error";
  const stackTrace = error instanceof Error ? error.stack ?? null : null;
  const payload = {
    environment: "production",
    occurredAt: new Date().toISOString(),
    errorCode,
    message,
    module: moduleName,
    severity: "ERROR",
    stackTrace,
    requestId: context.requestId,
    context: {
      route,
      method: context.method,
      statusCode: 500,
      errorCode,
      module: moduleName,
      requestId: context.requestId,
    },
  };
  const endpoint = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/api/v1/internal/monitoring/errors`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-monitoring-token": env.MONITORING_INGEST_TOKEN,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
        signal: AbortSignal.timeout(2_500),
      });

      if (response.ok) {
        return true;
      }
    } catch {
      // Fallback lokal dicatat oleh pemanggil; kegagalan ingest tidak boleh mengganggu request.
    }
  }

  console.error("Monitoring error ingest failed", {
    requestId: context.requestId,
    route,
    errorCode,
  });

  return false;
}
