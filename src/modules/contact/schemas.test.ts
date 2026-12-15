import { describe, expect, it } from "vitest";
import {
  contactDeleteSchema,
  contactListQuerySchema,
  contactPublicInputSchema,
  contactReplyCreateSchema,
  contactStatusUpdateSchema,
  isContactTransitionAllowed,
} from "./schemas";

const validMessage = {
  name: "Budi Santoso",
  email: "  Budi@Example.com ",
  subject: "Informasi jadwal ibadah",
  message: "Saya ingin mengetahui jadwal ibadah Minggu pagi.",
  consent: true,
  website: "",
};

describe("contact public input", () => {
  it("normalizes the email and applies defaults", () => {
    const parsed = contactPublicInputSchema.parse(validMessage);

    expect(parsed.email).toBe("budi@example.com");
    expect(parsed.website).toBe("");
  });

  it("rejects an invalid email", () => {
    expect(
      contactPublicInputSchema.safeParse({
        ...validMessage,
        email: "bukan-email",
      }).success,
    ).toBe(false);
  });

  it("rejects a name shorter than 2 characters", () => {
    expect(
      contactPublicInputSchema.safeParse({ ...validMessage, name: "A" }).success,
    ).toBe(false);
  });

  it("rejects a message shorter than 20 characters", () => {
    expect(
      contactPublicInputSchema.safeParse({
        ...validMessage,
        message: "Terlalu pendek.",
      }).success,
    ).toBe(false);
  });

  it("accepts a filled honeypot so the service can discard it silently", () => {
    expect(
      contactPublicInputSchema.safeParse({
        ...validMessage,
        website: "spam",
      }).success,
    ).toBe(true);
  });
});

describe("contact status transitions", () => {
  it("allows the documented transitions", () => {
    expect(isContactTransitionAllowed("NEW", "IN_PROGRESS")).toBe(true);
    expect(isContactTransitionAllowed("NEW", "RESOLVED")).toBe(true);
    expect(isContactTransitionAllowed("NEW", "SPAM")).toBe(true);
    expect(isContactTransitionAllowed("RESOLVED", "IN_PROGRESS")).toBe(true);
    expect(isContactTransitionAllowed("SPAM", "NEW")).toBe(true);
  });

  it("rejects reopening a resolved message back to NEW", () => {
    expect(isContactTransitionAllowed("RESOLVED", "NEW")).toBe(false);
    expect(isContactTransitionAllowed("IN_PROGRESS", "NEW")).toBe(false);
  });

  it("treats the same status as idempotent", () => {
    expect(isContactTransitionAllowed("SPAM", "SPAM")).toBe(true);
  });

  it("accepts a spam status update with a reason", () => {
    expect(
      contactStatusUpdateSchema.safeParse({
        status: "SPAM",
        reason: "Penawaran tidak relevan",
      }).success,
    ).toBe(true);
  });
});

describe("contact query and payloads", () => {
  it("parses comma-separated status filters", () => {
    const parsed = contactListQuerySchema.parse({
      status: "NEW, SPAM",
      page: "2",
    });

    expect(parsed.status).toEqual(["NEW", "SPAM"]);
    expect(parsed.limit).toBe(20);
  });

  it("rejects an unknown status filter", () => {
    expect(contactListQuerySchema.safeParse({ status: "UNKNOWN" }).success).toBe(
      false,
    );
  });

  it("rejects a reply body shorter than 20 characters", () => {
    expect(
      contactReplyCreateSchema.safeParse({ body: "Terima kasih." }).success,
    ).toBe(false);
  });

  it("rejects an empty delete confirmation", () => {
    expect(contactDeleteSchema.safeParse({ confirmText: "" }).success).toBe(
      false,
    );
  });
});
