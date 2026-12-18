import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { ReportColumn } from "./catalog";
import {
  buildReportCsv,
  buildReportPdf,
  buildReportXlsx,
  type ReportFileInput,
} from "./formatters";

const columns: ReportColumn[] = [
  { key: "fullName", label: "Nama", type: "text" },
  { key: "amount", label: "Nominal", type: "currency" },
  { key: "count", label: "Jumlah", type: "number" },
];

function input(
  rows: Array<Record<string, unknown>>,
  overrides: Partial<ReportFileInput> = {},
): ReportFileInput {
  return {
    title: "Daftar Anggota",
    churchName: "GKJW Jemaat Mulyorejo",
    generatedAt: new Date("2026-12-18T01:00:00.000Z"),
    filters: { status: "ACTIVE" },
    columns,
    rows,
    ...overrides,
  };
}

describe("Reporting formatters", () => {
  it("builds UTF-8 BOM CSV with headers, escaping and formula guards", () => {
    const buffer = buildReportCsv(
      input([
        {
          fullName: '=cmd,"x"',
          amount: 1_000_000,
          count: 2,
        },
      ]),
    );

    expect(buffer[0]).toBe(0xef);
    expect(buffer[1]).toBe(0xbb);
    expect(buffer[2]).toBe(0xbf);

    const text = buffer.toString("utf8");
    expect(text.startsWith("\uFEFFNama,Nominal,Jumlah\r\n")).toBe(true);
    expect(text).toContain('"\'=cmd,""x"""');
    expect(text).toContain("Rp 1.000.000");
    expect(text.endsWith("\r\n")).toBe(true);
  });

  it("builds header-only CSV when there are no rows", () => {
    expect(buildReportCsv(input([])).toString("utf8")).toBe(
      "\uFEFFNama,Nominal,Jumlah\r\n",
    );
  });

  it("builds XLSX with data sheet, filter sheet and formula guards", async () => {
    const buffer = await buildReportXlsx(
      input([
        {
          fullName: "=HYPERLINK(\"http://example.com\")",
          amount: 1_000_000,
          count: 3,
        },
      ]),
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const dataSheet = workbook.getWorksheet("Data");
    const filterSheet = workbook.getWorksheet("Filter");

    expect(dataSheet).toBeDefined();
    expect(filterSheet).toBeDefined();
    expect(dataSheet?.getRow(1).getCell(1).value).toBe("Nama");
    expect(dataSheet?.getRow(1).font?.bold).toBe(true);
    expect(dataSheet?.getRow(2).getCell(1).value).toBe(
      "'=HYPERLINK(\"http://example.com\")",
    );
    expect(dataSheet?.getRow(2).getCell(2).value).toBe("Rp 1.000.000");
    expect(filterSheet?.getRow(1).getCell(1).value).toBe("Filter");
  });

  it("builds a multi-page PDF for 842 rows with headers and currency", () => {
    const rows = Array.from({ length: 842 }, (_, index) => ({
      fullName: `Anggota ${index + 1}`,
      amount: 1_000_000,
      count: index + 1,
    }));
    const buffer = buildReportPdf(input(rows));
    const text = buffer.toString("latin1");

    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.endsWith("%%EOF\n")).toBe(true);
    expect(text).toContain("GKJW Jemaat Mulyorejo");
    expect(text).toContain("Rp 1.000.000");
    expect(text).toContain("Halaman 1 dari ");

    const pageCount = Number(/\/Count (\d+)/.exec(text)?.[1] ?? 0);
    expect(pageCount).toBeGreaterThan(10);
  });

  it("builds a valid empty PDF with a no-data message", () => {
    const text = buildReportPdf(input([])).toString("latin1");

    expect(text).toContain("Tidak ada data untuk filter ini.");
    expect(text).toContain("/Count 1");
  });
});
