import sanitizeHtml from "sanitize-html";
import { ApiError } from "@/lib/api/errors";

const ALLOWED_TAGS = [
  "strong",
  "b",
  "em",
  "i",
  "p",
  "br",
  "ul",
  "ol",
  "li",
  "a",
];

const ALLOWED_ATTRIBUTES = { a: ["href"] };

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.startsWith("#x") || code.startsWith("#X")) {
        const point = Number.parseInt(code.slice(2), 16);
        return Number.isFinite(point) && point >= 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : entity;
      }

      if (code.startsWith("#")) {
        const point = Number.parseInt(code.slice(1), 10);
        return Number.isFinite(point) && point >= 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : entity;
      }

      return NAMED_ENTITIES[code.toLowerCase()] ?? entity;
    },
  );
}

function plainText(html: string): string {
  const text = sanitizeHtml(
    html.replace(/<\/(?:p|li|ul|ol|div)>|<br\s*\/?>/gi, " "),
    {
      allowedTags: [],
      allowedAttributes: {},
    },
  );

  return decodeEntities(text).replace(/\s+/g, " ").trim();
}

function containsTag(html: string, tags: string[]): boolean {
  return new RegExp(`<\\s*(?:${tags.join("|")})\\b`, "i").test(html);
}

function assertSafeMarkup(html: string): void {
  if (containsTag(html, ["img"])) {
    throw new ApiError(
      422,
      "FAQ_IMAGE_NOT_ALLOWED",
      "Gambar tidak diizinkan pada FAQ.",
    );
  }

  if (containsTag(html, ["iframe", "object", "embed"])) {
    throw new ApiError(
      422,
      "FAQ_EMBED_NOT_ALLOWED",
      "Embed tidak diizinkan pada FAQ.",
    );
  }

  if (containsTag(html, ["script", "style", "svg", "video", "audio"])) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      "Jawaban mengandung konten yang tidak diizinkan.",
    );
  }

  const hrefPattern =
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;

  while ((match = hrefPattern.exec(html)) !== null) {
    const href = (match[1] ?? match[2] ?? match[3] ?? "").trim();

    if (!/^(https?:\/\/|mailto:)/i.test(href)) {
      throw new ApiError(
        422,
        "FAQ_LINK_INVALID",
        "Tautan pada jawaban tidak valid.",
      );
    }
  }
}

export function sanitizeFaqAnswer(input: string): {
  answerHtml: string;
  answerText: string;
  changed: boolean;
} {
  const source = input.trim();
  assertSafeMarkup(source);

  const answerHtml = sanitizeHtml(source, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ["http", "https", "mailto"],
    disallowedTagsMode: "discard",
  }).trim();
  const answerText = plainText(answerHtml);

  if (answerText.length < 20) {
    throw new ApiError(422, "FAQ_ANSWER_REQUIRED", "Jawaban wajib diisi.");
  }

  if (answerText.length > 500) {
    throw new ApiError(
      422,
      "FAQ_ANSWER_TOO_LONG",
      "Jawaban maksimal 500 karakter.",
    );
  }

  return {
    answerHtml,
    answerText,
    changed: answerHtml !== source,
  };
}

export function renderFaqAnswerHtml(input: string): string {
  return sanitizeHtml(input, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https", "mailto"],
    disallowedTagsMode: "discard",
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const external = /^https?:\/\//i.test(href);

        return {
          tagName,
          attribs: external
            ? {
                ...attribs,
                rel: "noopener noreferrer",
                target: "_blank",
              }
            : attribs,
        };
      },
    },
  });
}
