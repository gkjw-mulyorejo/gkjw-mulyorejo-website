import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  documentCreateInputSchema,
  documentListQuerySchema,
  documentPublicListQuerySchema,
  documentUpdateSchema,
  documentVersionCreateSchema,
  effectiveNextNumber,
  documentNumberPreview,
  formatDocumentNumber,
  normalizeTags,
  parseTagsInput,
  validateDocumentMetadata,
} from "./schemas";

const NOVEMBER_2026 = new Date("2026-11-20T03:00:00.000Z");

function errorCode(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    return error instanceof ApiError ? error.code : "UNKNOWN";
  }

  return "NO_ERROR";
}

describe("document number formatting", () => {
  it("formats the default rule", () => {
    expect(
      formatDocumentNumber(
        { code: "ADM", format: "{seq:3}/ADM/{roman_month}/{year}" },
        1,
        NOVEMBER_2026,
      ),
    ).toBe("001/ADM/XI/2026");
  });

  it("supports all documented tokens and no padding", () => {
    expect(
      formatDocumentNumber(
        { code: "KEU", format: "{seq}/{code}/{month}/{roman_month}/{year}" },
        7,
        NOVEMBER_2026,
      ),
    ).toBe("7/KEU/11/XI/2026");
  });

  it("rejects a format without a sequence token", () => {
    expect(
      errorCode(() =>
        formatDocumentNumber({ code: "ADM", format: "{code}/{year}" }, 1),
      ),
    ).toBe("DOC_NUMBER_FORMAT_INVALID");
  });

  it("rejects an unknown token", () => {
    expect(
      errorCode(() =>
        formatDocumentNumber(
          { code: "ADM", format: "{seq:3}/{unknown}/{year}" },
          1,
        ),
      ),
    ).toBe("DOC_NUMBER_TOKEN_INVALID");
  });

  it("resets the year sequence in preview", () => {
    expect(
      effectiveNextNumber(
        {
          code: "ADM",
          format: "{seq:3}/{year}",
          nextNumber: 12,
          resetPeriod: "YEAR",
          lastResetYear: 2025,
        },
        NOVEMBER_2026,
      ),
    ).toBe(1);
    expect(
      documentNumberPreview(
        {
          code: "ADM",
          format: "{seq:3}/{year}",
          nextNumber: 12,
          resetPeriod: "YEAR",
          lastResetYear: 2025,
        },
        NOVEMBER_2026,
      ),
    ).toBe("001/2026");
  });

  it("does not reset when the reset period is NEVER", () => {
    expect(
      effectiveNextNumber(
        {
          code: "ADM",
          format: "{seq:3}/{year}",
          nextNumber: 12,
          resetPeriod: "NEVER",
          lastResetYear: 2025,
        },
        NOVEMBER_2026,
      ),
    ).toBe(12);
  });
});

describe("document metadata", () => {
  it("normalizes tags to lowercase, unique, and sorted", () => {
    expect(normalizeTags([" Pelayanan ", "keputusan", "PELAYANAN"])).toEqual([
      "keputusan",
      "pelayanan",
    ]);
  });

  it("parses comma-separated and JSON tags", () => {
    expect(parseTagsInput("satu, dua, satu")).toEqual(["satu", "dua", "satu"]);
    expect(parseTagsInput('["A","B"]')).toEqual(["A", "B"]);
  });

  it("requires period metadata for KEUANGAN", () => {
    expect(
      errorCode(() =>
        validateDocumentMetadata("KEUANGAN", {}, { required: true }),
      ),
    ).toBe("DOC_METADATA_REQUIRED");
  });

  it("validates KEUANGAN period format", () => {
    expect(
      errorCode(() => validateDocumentMetadata("KEUANGAN", { period: "2026-13" })),
    ).toBe("DOC_METADATA_INVALID");
  });

  it("accepts valid category metadata", () => {
    expect(
      validateDocumentMetadata("KEUANGAN", { period: "2026-11" }, { required: true }),
    ).toEqual({ period: "2026-11" });
    expect(
      validateDocumentMetadata("ADMINISTRASI", { issuer: "Majelis" }),
    ).toEqual({ issuer: "Majelis" });
    expect(validateDocumentMetadata("LAINNYA", {})).toEqual({});
  });

  it("rejects unknown metadata fields", () => {
    expect(
      errorCode(() =>
        validateDocumentMetadata("ADMINISTRASI", { issuer: "Majelis", extra: "x" }),
      ),
    ).toBe("DOC_METADATA_INVALID");
  });
});

describe("document Google Drive input", () => {
  const validInput = {
    title: "Surat Keputusan Majelis",
    category: "LAINNYA",
    documentDate: "2026-12-01",
    driveUrl:
      "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing",
    mimeType: "application/pdf",
  };

  it("accepts a Drive file link and applies defaults", () => {
    const parsed = documentCreateInputSchema.parse(validInput);

    expect(parsed.visibility).toBe("PRIVATE");
    expect(parsed.tags).toEqual([]);
  });

  it("rejects a Drive folder link", () => {
    expect(
      documentCreateInputSchema.safeParse({
        ...validInput,
        driveUrl: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn",
      }).success,
    ).toBe(false);
  });

  it("rejects a Google Docs link", () => {
    expect(
      documentCreateInputSchema.safeParse({
        ...validInput,
        driveUrl: "https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit",
      }).success,
    ).toBe(false);
  });

  it("rejects a filename whose extension does not match the MIME type", () => {
    expect(
      documentCreateInputSchema.safeParse({
        ...validInput,
        originalFilename: "surat.docx",
      }).success,
    ).toBe(false);
  });

  it("rejects a size above 20 MB", () => {
    expect(
      documentCreateInputSchema.safeParse({
        ...validInput,
        sizeBytes: 20_971_521,
      }).success,
    ).toBe(false);
  });

  it("requires a Drive link and change note for a new version", () => {
    expect(
      documentVersionCreateSchema.safeParse({
        changeNote: "Revisi tanda tangan",
      }).success,
    ).toBe(false);
    expect(
      documentVersionCreateSchema.safeParse({
        changeNote: "Revisi tanda tangan",
        driveUrl: validInput.driveUrl,
        mimeType: validInput.mimeType,
      }).success,
    ).toBe(true);
  });
});

describe("document query schemas", () => {
  it("applies CMS list defaults", () => {
    expect(documentListQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
      sort: "documentDate",
      order: "desc",
    });
  });

  it("caps public list limits", () => {
    expect(
      documentPublicListQuerySchema.safeParse({ limit: "25" }).success,
    ).toBe(false);
  });

  it("rejects update payloads without expectedUpdatedAt", () => {
    expect(
      documentUpdateSchema.safeParse({ title: "Judul baru" }).success,
    ).toBe(false);
  });
});
