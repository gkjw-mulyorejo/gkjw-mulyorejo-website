import { env } from "@/lib/env";
import { ApiError } from "@/lib/api/errors";

export type RateLimitState = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfter: number;
};

type PipelineEntry = { result: unknown; error?: string };

async function pipeline(commands: Array<Array<string | number>>): Promise<unknown[]> {
  let response: Response;

  try {
    response = await fetch(
      `${env.UPSTASH_REDIS_REST_URL.replace(/\/$/, "")}/pipeline`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(commands),
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      },
    );
  } catch {
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "Layanan keamanan sedang tidak tersedia.");
  }

  if (!response.ok) {
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "Layanan keamanan sedang tidak tersedia.");
  }

  const payload = (await response.json()) as PipelineEntry[];

  if (!Array.isArray(payload) || payload.some((entry) => entry.error)) {
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "Layanan keamanan sedang tidak tersedia.");
  }

  return payload.map((entry) => entry.result);
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function getRateLimit(key: string, limit: number): Promise<RateLimitState> {
  const [value, ttl] = await pipeline([
    ["GET", key],
    ["TTL", key],
  ]);
  const count = toNumber(value);
  const ttlSeconds = Math.max(0, toNumber(ttl));
  const resetAt = Date.now() + ttlSeconds * 1000;

  return {
    allowed: count < limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
    retryAfter: count >= limit ? Math.max(1, ttlSeconds) : 0,
  };
}

export async function recordRateLimitFailure(
  key: string,
  windowSeconds: number,
): Promise<void> {
  await pipeline([
    ["INCR", key],
    ["EXPIRE", key, windowSeconds, "NX"],
  ]);
}

export async function consumeRateLimit(
  key: string,
  windowSeconds: number,
): Promise<number> {
  const [count] = await pipeline([
    ["INCR", key],
    ["EXPIRE", key, windowSeconds, "NX"],
  ]);

  return toNumber(count);
}

export async function claimOneTimeKey(
  key: string,
  windowSeconds: number,
): Promise<boolean> {
  const [result] = await pipeline([
    ["SET", key, "1", "NX", "EX", windowSeconds],
  ]);

  return result === "OK";
}

export async function clearRateLimit(key: string): Promise<void> {
  await pipeline([["DEL", key]]);
}

export function rateLimitHeaders(state: RateLimitState): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(state.limit),
    "X-RateLimit-Remaining": String(state.remaining),
    "X-RateLimit-Reset": String(Math.ceil(state.resetAt / 1000)),
    ...(state.retryAfter > 0 ? { "Retry-After": String(state.retryAfter) } : {}),
  };
}
