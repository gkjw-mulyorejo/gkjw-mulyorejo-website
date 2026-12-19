import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatDate,
  formatDateRange,
  formatDateTime,
  stripHtml,
  truncateText,
} from "./format";

describe("format helpers", () => {
  it("formats date-only values in WIB without shifting the day", () => {
    expect(formatDate("2026-12-19")).toBe("19 Desember 2026");
    expect(formatDate("2026-12-19", "short")).toBe("19 Des 2026");
  });

  it("formats date-time values in WIB", () => {
    expect(formatDateTime("2026-12-19T07:05:00.000Z")).toBe("19 Des 2026, 14.05");
  });

  it("formats date ranges", () => {
    expect(formatDateRange("2026-12-19", "2026-12-19")).toBe(
      "19 Desember 2026",
    );
    expect(formatDateRange("2026-12-19", "2026-12-20")).toBe(
      "19 Desember 2026 – 20 Desember 2026",
    );
    expect(formatDateRange(null, null)).toBe("Tanggal menyusul");
  });

  it("formats byte sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1_572_864)).toBe("1.5 MB");
    expect(formatBytes(null)).toBe("");
  });

  it("strips markup and truncates on word boundaries", () => {
    expect(stripHtml("<p>Halo <strong>jemaat</strong></p>")).toBe(
      "Halo jemaat",
    );
    expect(truncateText("Satu dua tiga empat", 12)).toBe("Satu dua…");
  });
});
