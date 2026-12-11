import { describe, expect, it } from "vitest";
import { documentFilename } from "./serializers";

describe("documentFilename", () => {
  it("uses the title and the MIME extension", () => {
    expect(documentFilename("Surat Keputusan Majelis 2026", "application/pdf")).toBe(
      "Surat-Keputusan-Majelis-2026.pdf",
    );
  });

  it("removes unsafe characters and falls back", () => {
    expect(
      documentFilename(
        '../../etc/passwd "x"',
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    ).toBe("etcpasswd-x.docx");
    expect(documentFilename("???", "application/pdf")).toBe("dokumen.pdf");
  });
});
