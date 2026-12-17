import { describe, expect, it } from "vitest";
import {
  createFingerprint,
  extractTopStackFrame,
  normalizeFingerprintMessage,
  sanitizeContext,
  sanitizeMessage,
  sanitizeStackTrace,
} from "./sanitize";

describe("monitoring sanitizer", () => {
  it("meredaksi kredensial, PII, dan query string pada pesan", () => {
    const message = sanitizeMessage(
      "POST /api/v1/members?token=rahasia&x=1 password=abc email budi@example.com NIK 3578000000000001 HP 081234567890 kartu 123456789012",
    );

    expect(message).not.toContain("rahasia");
    expect(message).not.toContain("abc");
    expect(message).not.toContain("budi@example.com");
    expect(message).not.toContain("3578000000000001");
    expect(message).not.toContain("081234567890");
    expect(message).not.toContain("123456789012");
    expect(message).not.toContain("?token");
    expect(message).toContain("[REDACTED]");
    expect(message).toContain("[EMAIL]");
    expect(message).toContain("[NIK]");
    expect(message).toContain("[PHONE]");
    expect(message).toContain("[NUMBER]");
  });

  it("mengganti pesan yang hanya berisi PII dengan [REDACTED]", () => {
    expect(sanitizeMessage("budi@example.com")).toBe("[REDACTED]");
    expect(sanitizeMessage("3578000000000001")).toBe("[REDACTED]");
  });

  it("menyimpan stack relatif dan melacak pemotongan", () => {
    const stack = sanitizeStackTrace(
      "Error: gagal\n    at handler (/var/task/app/modules/members/service.ts:42:13)\n    at node_modules/lib/index.js:1:1",
    );

    expect(stack.stackTruncated).toBe(false);
    expect(stack.stackTrace).toContain(
      "at handler (app/modules/members/service.ts:42:13)",
    );
    expect(stack.stackTrace).not.toContain("/var/task/");
    expect(extractTopStackFrame(stack.stackTrace)).toBe(
      "app/modules/members/service.ts:42:13",
    );

    const longStack = sanitizeStackTrace("x".repeat(25_000));
    expect(longStack.stackTrace?.length).toBe(20_000);
    expect(longStack.stackTruncated).toBe(true);
  });

  it("mengambil frame aplikasi pertama dan melewati node_modules", () => {
    const stack = [
      "Error: rusak",
      "    at node_modules/library/index.js:10:5",
      "    at app/modules/members/service.ts:42:13",
      "    at app/modules/members/route.ts:12:3",
    ].join("\n");

    expect(extractTopStackFrame(stack)).toBe(
      "app/modules/members/service.ts:42:13",
    );
  });

  it("menormalkan pesan dinamis untuk fingerprint tanpa PII", () => {
    const first = createFingerprint({
      module: "members",
      errorCode: "INTERNAL_SERVER_ERROR",
      message:
        "Member 0193f2c4-1111-7222-8333-000000000001 gagal pada 2026-11-28T08:00:00.000Z",
      stackTrace: "Error: x\n at app/service.ts:10:2",
    });
    const second = createFingerprint({
      module: "members",
      errorCode: "INTERNAL_SERVER_ERROR",
      message:
        "Member 0193f2c4-aaaa-7bbb-8ccc-111111111111 gagal pada 2026-11-29T09:30:00.000Z",
      stackTrace: "Error: x\n at app/service.ts:10:2",
    });
    const otherModule = createFingerprint({
      module: "finance",
      errorCode: "INTERNAL_SERVER_ERROR",
      message:
        "Member 0193f2c4-1111-7222-8333-000000000001 gagal pada 2026-11-28T08:00:00.000Z",
      stackTrace: "Error: x\n at app/service.ts:10:2",
    });

    expect(first).toBe(second);
    expect(first).not.toBe(otherModule);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(normalizeFingerprintMessage("Timeout after 30000ms")).toContain(
      "{number}ms",
    );
    expect(
      normalizeFingerprintMessage("Duplicate NIK [NIK] MBR-000001"),
    ).toBe("Duplicate NIK [NIK] {id}");
  });

  it("membatasi context ke allowlist, merawat angka, dan total 4 KB", () => {
    const context = sanitizeContext({
      route: "/api/v1/members?token=abc",
      method: "POST",
      statusCode: 500,
      durationMs: "120",
      module: "members",
      password: "abc",
      headers: { authorization: "Bearer abc" },
      release: "x".repeat(600),
    });

    expect(context).toMatchObject({
      route: "/api/v1/members",
      method: "POST",
      statusCode: 500,
      durationMs: 120,
      module: "members",
    });
    expect(context).not.toHaveProperty("password");
    expect(context).not.toHaveProperty("headers");
    expect((context.release as string).length).toBe(500);
    expect(
      Buffer.byteLength(JSON.stringify(context), "utf8"),
    ).toBeLessThanOrEqual(4_096);
  });
});
