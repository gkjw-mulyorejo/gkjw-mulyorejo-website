import ExcelJS from "exceljs";
import type { ReportColumn } from "./catalog";
import {
  csvCell,
  formatFilterLabel,
  formatRupiah,
  safeSpreadsheetCell,
} from "./utils";

export type ReportRow = Record<string, unknown>;

export type ReportFileInput = {
  title: string;
  churchName: string;
  generatedAt: Date;
  filters: Record<string, unknown>;
  columns: readonly ReportColumn[];
  rows: readonly ReportRow[];
};

function cellText(column: ReportColumn, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (column.type === "currency") {
    return formatRupiah(Number(value));
  }

  if (column.type === "number") {
    return new Intl.NumberFormat("id-ID").format(Number(value));
  }

  return String(value);
}

function filterRows(input: ReportFileInput): Array<[string, string]> {
  return Object.entries(input.filters)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => [key, formatFilterLabel(value)]);
}

export function buildReportCsv(input: ReportFileInput): Buffer {
  const lines = [
    input.columns.map((column) => csvCell(column.label)).join(","),
    ...input.rows.map((row) =>
      input.columns
        .map((column) => csvCell(cellText(column, row[column.key])))
        .join(","),
    ),
  ];

  return Buffer.from(`\uFEFF${lines.join("\r\n")}\r\n`, "utf8");
}

function autoWidth(header: string, values: string[]): number {
  const longest = values.reduce(
    (length, value) => Math.max(length, value.length),
    header.length,
  );

  return Math.min(Math.max(longest + 2, 10), 60);
}

export async function buildReportXlsx(input: ReportFileInput): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Data");

  sheet.columns = input.columns.map((column) => ({
    header: column.label,
    key: column.key,
    width: autoWidth(
      column.label,
      input.rows.map((row) => cellText(column, row[column.key])),
    ),
    style:
      column.type === "number" || column.type === "currency"
        ? { alignment: { horizontal: "right" } }
        : undefined,
  }));

  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  for (const row of input.rows) {
    sheet.addRow(
      Object.fromEntries(
        input.columns.map((column) => [
          column.key,
          safeSpreadsheetCell(cellText(column, row[column.key])),
        ]),
      ),
    );
  }

  const filterSheet = workbook.addWorksheet("Filter");
  filterSheet.columns = [
    { header: "Filter", key: "key", width: 24 },
    { header: "Nilai", key: "value", width: 50 },
  ];
  filterSheet.getRow(1).font = { bold: true };
  filterSheet.views = [{ state: "frozen", ySplit: 1 }];

  const generatedAt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(input.generatedAt);

  filterSheet.addRow({ key: "Laporan", value: input.title });
  filterSheet.addRow({ key: "Gereja", value: input.churchName });
  filterSheet.addRow({ key: "Waktu cetak", value: generatedAt });

  for (const [key, value] of filterRows(input)) {
    filterSheet.addRow({ key, value });
  }

  const buffer = await workbook.xlsx.writeBuffer();

  return Buffer.from(buffer);
}

function pdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function textCommand(
  x: number,
  y: number,
  font: "F1" | "F2",
  size: number,
  value: string,
): string {
  return `BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfText(value)}) Tj ET`;
}

function lineCommand(x1: number, y1: number, x2: number, y2: number): string {
  return `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`;
}

function truncate(value: string, width: number, fontSize: number): string {
  const maxChars = Math.max(3, Math.floor(width / (fontSize * 0.52)));

  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 1)}…`;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_MARGIN = 36;
const ROW_HEIGHT = 15;

export function buildReportPdf(input: ReportFileInput): Buffer {
  const generatedAt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
    timeStyle: "short",
  }).format(input.generatedAt);
  const filterLines = filterRows(input).map(
    ([key, value]) => `${key}: ${value}`,
  );
  const headerHeight = 112 + filterLines.length * 10;
  const tableTop = PAGE_HEIGHT - PAGE_MARGIN - headerHeight;
  const rowsPerPage = Math.max(
    5,
    Math.floor((tableTop - PAGE_MARGIN - 28) / ROW_HEIGHT),
  );
  const pageCount = Math.max(1, Math.ceil(input.rows.length / rowsPerPage));
  const columnWeights = input.columns.map((column) => {
    if (column.type === "currency" || column.type === "number") return 1.2;
    if (column.type === "date") return 1.35;
    return 1.8;
  });
  const weightTotal = columnWeights.reduce((sum, weight) => sum + weight, 0);
  const availableWidth = PAGE_WIDTH - PAGE_MARGIN * 2;
  const columnWidths = columnWeights.map(
    (weight) => (availableWidth * weight) / weightTotal,
  );

  const pages: string[] = [];

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    const commands: string[] = [];
    commands.push(textCommand(PAGE_MARGIN, PAGE_HEIGHT - 42, "F2", 12, input.churchName));
    commands.push(textCommand(PAGE_MARGIN, PAGE_HEIGHT - 64, "F2", 17, input.title));
    commands.push(
      textCommand(PAGE_MARGIN, PAGE_HEIGHT - 82, "F1", 8, `Dicetak: ${generatedAt} WIB`),
    );

    filterLines.forEach((line, index) => {
      commands.push(
        textCommand(
          PAGE_MARGIN,
          PAGE_HEIGHT - 98 - index * 10,
          "F1",
          7,
          line,
        ),
      );
    });

    let y = tableTop;
    const headerY = y;
    let x = PAGE_MARGIN;

    commands.push("0.85 0.85 0.85 rg");
    commands.push(
      `${PAGE_MARGIN} ${headerY - 3} ${availableWidth} ${ROW_HEIGHT} re f`,
    );
    commands.push("0 0 0 rg");

    input.columns.forEach((column, index) => {
      const width = columnWidths[index];
      commands.push(
        textCommand(
          x + 2,
          y + 3,
          "F2",
          7,
          truncate(column.label, width - 4, 7),
        ),
      );
      x += width;
    });

    commands.push(lineCommand(PAGE_MARGIN, headerY - 3, PAGE_MARGIN + availableWidth, headerY - 3));

    y -= ROW_HEIGHT;
    const start = pageIndex * rowsPerPage;
    const end = Math.min(start + rowsPerPage, input.rows.length);

    for (let rowIndex = start; rowIndex < end; rowIndex += 1) {
      const row = input.rows[rowIndex];
      x = PAGE_MARGIN;

      input.columns.forEach((column, index) => {
        const width = columnWidths[index];
        const value = cellText(column, row[column.key]);
        commands.push(
          textCommand(x + 2, y + 3, "F1", 7, truncate(value, width - 4, 7)),
        );
        x += width;
      });

      y -= ROW_HEIGHT;
    }

    let gridY = headerY + ROW_HEIGHT;
    for (let rowIndex = 0; rowIndex <= end - start; rowIndex += 1) {
      commands.push(
        lineCommand(PAGE_MARGIN, gridY - ROW_HEIGHT, PAGE_MARGIN + availableWidth, gridY - ROW_HEIGHT),
      );
      gridY -= ROW_HEIGHT;
    }

    x = PAGE_MARGIN;
    commands.push(lineCommand(x, headerY + ROW_HEIGHT, x, headerY - ROW_HEIGHT * (end - start + 1)));
    input.columns.forEach((_column, index) => {
      x += columnWidths[index];
      commands.push(
        lineCommand(x, headerY + ROW_HEIGHT, x, headerY - ROW_HEIGHT * (end - start + 1)),
      );
    });

    commands.push(
      textCommand(
        PAGE_MARGIN,
        24,
        "F1",
        8,
        `Halaman ${pageIndex + 1} dari ${pageCount}`,
      ),
    );

    if (input.rows.length === 0) {
      commands.push(
        textCommand(PAGE_MARGIN, tableTop - ROW_HEIGHT, "F1", 8, "Tidak ada data untuk filter ini."),
      );
    }

    pages.push(commands.join("\n"));
  }

  const objects: string[] = [];
  const addObject = (content: string): number => {
    objects.push(content);
    return objects.length;
  };
  const catalogId = addObject("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesId = addObject("");
  const regularFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const boldFontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];

  for (const content of pages) {
    const stream = Buffer.from(content, "latin1");
    const contentId = addObject(
      `<< /Length ${stream.length} >>\nstream\n${content}\nendstream`,
    );
    pageIds.push(
      addObject(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      ),
    );
  }

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
