import { describe, expect, it } from "vitest";
import { renderContentMarkdown } from "./rich-text";

describe("Content rich text", () => {
  it("renders markdown and keeps the allowlist", () => {
    const html = renderContentMarkdown(
      "## Jadwal\n\n**Ibadah** Minggu [tautan](https://example.com).",
    );

    expect(html).toContain("<h2>Jadwal</h2>");
    expect(html).toContain("<strong>Ibadah</strong>");
    expect(html).toContain('rel="noopener noreferrer" target="_blank"');
  });

  it("removes raw scripts and images", () => {
    const html = renderContentMarkdown(
      '<script>alert("x")</script><img src="x.png">Isi aman',
    );

    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("Isi aman");
  });

  it("drops javascript links", () => {
    const html = renderContentMarkdown("[klik](javascript:alert(1))");

    expect(html).not.toContain("javascript:");
  });
});
