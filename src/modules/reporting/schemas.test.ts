import { describe, expect, it } from "vitest";
import { parseReportingBody } from "./http";
import {
  reportPreviewSchema,
  reportScheduleCreateSchema,
} from "./schemas";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/v1/reports/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Reporting request schemas", () => {
  it("accepts daily schedules with explicit null day fields", () => {
    const result = reportScheduleCreateSchema.safeParse({
      name: "Harian",
      reportType: "WORSHIP_ATTENDANCE",
      format: "PDF",
      filters: {},
      frequency: "DAILY",
      dayOfWeek: null,
      dayOfMonth: null,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.timeOfDay).toBe("06:00");
      expect(result.data.dayOfWeek).toBeNull();
      expect(result.data.dayOfMonth).toBeNull();
    }
  });

  it("rejects monthly schedules on day 29 and unknown top-level fields", () => {
    expect(
      reportScheduleCreateSchema.safeParse({
        name: "Bulanan",
        reportType: "WORSHIP_ATTENDANCE",
        format: "PDF",
        filters: {},
        frequency: "MONTHLY",
        dayOfMonth: 29,
      }).success,
    ).toBe(false);

    expect(
      reportPreviewSchema.safeParse({
        reportType: "MEMBERS",
        filters: {},
        unexpected: true,
      }).success,
    ).toBe(false);
  });

  it("maps invalid report types and filter fields to reporting error codes", async () => {
    await expect(
      parseReportingBody(
        jsonRequest({ reportType: "X", filters: {} }),
        reportPreviewSchema,
      ),
    ).rejects.toMatchObject({ code: "REPORT_TYPE_INVALID" });

    await expect(
      parseReportingBody(
        jsonRequest({
          name: "Bulanan",
          reportType: "WORSHIP_ATTENDANCE",
          format: "PDF",
          filters: {},
          frequency: "MONTHLY",
          dayOfMonth: 29,
        }),
        reportScheduleCreateSchema,
      ),
    ).rejects.toMatchObject({ code: "REPORT_FILTER_INVALID" });
  });
});
