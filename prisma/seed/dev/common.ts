import { createHash } from "node:crypto";
import type { Prisma } from "../../../src/generated/prisma/client";

export type DevSeedContext = {
  tx: Prisma.TransactionClient;
  actorId: string;
  now: Date;
  today: Date;
};

const JAKARTA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function devId(key: string): string {
  const hex = createHash("sha256")
    .update(`gkjw-dev-fixture:${key}`)
    .digest("hex");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function dateUtc(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function todayWib(now: Date): Date {
  return dateUtc(JAKARTA_DATE.format(now));
}

export function dateOffset(ctx: Pick<DevSeedContext, "now">, days: number): Date {
  const shifted = new Date(ctx.now.getTime() + days * 86_400_000);
  return dateUtc(JAKARTA_DATE.format(shifted));
}

export function timestampOffset(
  ctx: Pick<DevSeedContext, "now">,
  days: number,
  hours = 0,
): Date {
  return new Date(
    ctx.now.getTime() + days * 86_400_000 + hours * 3_600_000,
  );
}

export function timeOnlyUtc(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

export function romanMonth(month: number): string {
  return (
    ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][
      month - 1
    ] ?? "I"
  );
}

export function monthOffset(ctx: Pick<DevSeedContext, "now">, months: number): {
  year: number;
  month: number;
  period: string;
} {
  const value = new Date(ctx.now);
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth() + months);
  const year = value.getUTCFullYear();
  const month = value.getUTCMonth() + 1;

  return {
    year,
    month,
    period: `${year}-${String(month).padStart(2, "0")}`,
  };
}
