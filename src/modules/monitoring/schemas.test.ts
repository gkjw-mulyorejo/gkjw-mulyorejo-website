import { describe, expect, it } from "vitest";
import {
  monitoringExportQuerySchema,
  monitoringIngestSchema,
  monitoringListQuerySchema,
  monitoringSummaryQuerySchema,
} from "./schemas";
import { resolveMonitoringDateRange } from "./service";

const NOW = new Date("2026-11-28T10:00:00.000Z");

describe("Monitoring schemas", () => {
  it("memberi default ingest dan menerima errorCode/stack opsional", () => {
    const parsed = monitoringIngestSchema.parse({
      environment: "production",
      occurredAt: "2026-11-28T09:58:00.000Z",
      message: "Error",
    });

    expect(parsed.errorCode).toBeNull();
    expect(parsed.module).toBeNull();
    expect(parsed.severity).toBeUndefined();
  });

  it("menolak errorCode yang tidak sesuai pola", () => {
    expect(
      monitoringIngestSchema.safeParse({
        environment: "production",
        occurredAt: "2026-11-28T09:58:00.000Z",
        errorCode: "error kecil",
        message: "Error",
      }).success,
    ).toBe(false);
  });

  it("memvalidasi query filter dan export", () => {
    const list = monitoringListQuerySchema.parse({
      fingerprint: "ABCDEF123456",
      page: "2",
      limit: "50",
    });

    expect(list.fingerprint).toBe("abcdef123456");
    expect(list.page).toBe(2);
    expect(list.limit).toBe(50);
    expect(monitoringListQuerySchema.safeParse({ q: "x".repeat(101) }).success).toBe(
      false,
    );
    expect(monitoringSummaryQuerySchema.safeParse({ page: "1" }).success).toBe(
      false,
    );

    const exported = monitoringExportQuerySchema.parse({ format: "xlsx" });
    expect(exported.format).toBe("XLSX");
  });

  it("menghitung rentang default 24 jam dan batas 7 hari", () => {
    const defaultRange = resolveMonitoringDateRange({}, NOW);
    expect(defaultRange.to).toEqual(NOW);
    expect(defaultRange.to.getTime() - defaultRange.from.getTime()).toBe(
      24 * 60 * 60 * 1000,
    );

    const week = resolveMonitoringDateRange(
      { dateFrom: "2026-11-21", dateTo: "2026-11-27" },
      NOW,
    );
    expect(week.from.toISOString()).toBe("2026-11-20T17:00:00.000Z");
    expect(week.to.toISOString()).toBe("2026-11-27T16:59:59.999Z");

    expect(() =>
      resolveMonitoringDateRange(
        { dateFrom: "2026-11-20", dateTo: "2026-11-28" },
        NOW,
      ),
    ).toThrow("Rentang monitoring maksimal tujuh hari.");
    expect(() =>
      resolveMonitoringDateRange(
        { dateFrom: "2026-11-28", dateTo: "2026-11-27" },
        NOW,
      ),
    ).toThrow("Rentang tanggal monitoring tidak valid.");
  });
});
