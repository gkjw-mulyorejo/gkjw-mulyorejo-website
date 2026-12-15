import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { renderFaqAnswerHtml, sanitizeFaqAnswer } from "./rich-text";

function errorCode(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    return error instanceof ApiError ? error.code : "UNKNOWN";
  }

  return "NO_ERROR";
}

describe("FAQ rich text", () => {
  it("keeps the allowlist and strips unsafe attributes", () => {
    const result = sanitizeFaqAnswer(
      '<p class="x" onclick="alert(1)">Halo <strong>dunia</strong> <em>gereja</em> <a href="https://example.com" style="color:red">tautan</a></p>',
    );

    expect(result.answerHtml).toBe(
      '<p>Halo <strong>dunia</strong> <em>gereja</em> <a href="https://example.com">tautan</a></p>',
    );
    expect(result.answerText).toBe("Halo dunia gereja tautan");
    expect(result.changed).toBe(true);
  });

  it("decodes entities and collapses whitespace for plain text", () => {
    const result = sanitizeFaqAnswer(
      "<p>Halo&nbsp;dunia &amp; <strong>kita</strong></p><ul><li>Satu</li><li>Dua</li></ul>",
    );

    expect(result.answerText).toBe("Halo dunia & kita Satu Dua");
  });

  it("rejects images and embeds", () => {
    expect(
      errorCode(() =>
        sanitizeFaqAnswer('<p>Jawaban cukup panjang <img src="x.png"> ini.</p>'),
      ),
    ).toBe("FAQ_IMAGE_NOT_ALLOWED");
    expect(
      errorCode(() =>
        sanitizeFaqAnswer('<p>Jawaban cukup panjang <iframe src="x"></iframe> ini.</p>'),
      ),
    ).toBe("FAQ_EMBED_NOT_ALLOWED");
  });

  it("rejects unsafe scripts and links", () => {
    expect(
      errorCode(() =>
        sanitizeFaqAnswer("<p>Jawaban cukup panjang <script>x</script> ini.</p>"),
      ),
    ).toBe("VALIDATION_ERROR");
    expect(
      errorCode(() =>
        sanitizeFaqAnswer(
          '<p>Jawaban cukup panjang <a href="javascript:alert(1)">ini</a>.</p>',
        ),
      ),
    ).toBe("FAQ_LINK_INVALID");
  });

  it("validates the plain text length", () => {
    expect(errorCode(() => sanitizeFaqAnswer("<p>pendek</p>"))).toBe(
      "FAQ_ANSWER_REQUIRED",
    );
    expect(
      errorCode(() => sanitizeFaqAnswer(`<p>${"a".repeat(501)}</p>`)),
    ).toBe("FAQ_ANSWER_TOO_LONG");
  });

  it("adds rel and target to external links on render", () => {
    const html = renderFaqAnswerHtml(
      '<p>Buka <a href="https://example.com">tautan</a> atau <a href="mailto:admin@example.com">email</a>.</p>',
    );

    expect(html).toContain(
      'href="https://example.com" rel="noopener noreferrer" target="_blank"',
    );
    expect(html).toContain('href="mailto:admin@example.com"');
    expect(html).not.toContain('mailto:admin@example.com" rel=');
  });
});
