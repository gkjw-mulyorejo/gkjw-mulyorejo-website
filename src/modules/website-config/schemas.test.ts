import { describe, expect, it } from "vitest";
import {
  announcementCreateSchema,
  footerUpdateSchema,
  navigationCreateSchema,
  navigationReorderSchema,
  settingsUpdateSchema,
  themeCreateSchema,
} from "./schemas";

describe("Website config schemas", () => {
  it("parses navigation create defaults and rejects empty labels", () => {
    const parsed = navigationCreateSchema.parse({
      location: "HEADER",
      label: "Ibadah",
      linkType: "INTERNAL",
      url: "/ibadah",
    });

    expect(parsed.target).toBe("SELF");
    expect(parsed.isActive).toBe(true);
    expect(parsed.parentId).toBeNull();
    expect(
      navigationCreateSchema.safeParse({
        location: "HEADER",
        label: " ",
        linkType: "INTERNAL",
        url: "/ibadah",
      }).success,
    ).toBe(false);
  });

  it("parses reorder items with nullable parents", () => {
    const parsed = navigationReorderSchema.parse({
      location: "HEADER",
      items: [
        { id: "0193f2c4-2222-7000-8000-000000000001", parentId: null, sortOrder: 0 },
        {
          id: "0193f2c4-2222-7000-8000-000000000002",
          parentId: "0193f2c4-2222-7000-8000-000000000001",
          sortOrder: "2",
        },
      ],
    });

    expect(parsed.items[1].sortOrder).toBe(2);
  });

  it("normalizes empty announcement link fields to null", () => {
    const parsed = announcementCreateSchema.parse({
      message: "Ibadah Natal 25 Desember pukul 08.00.",
      linkLabel: " ",
      linkUrl: "",
      endsAt: null,
    });

    expect(parsed.linkLabel).toBeNull();
    expect(parsed.linkUrl).toBeNull();
    expect(parsed.isActive).toBe(true);
  });

  it("validates theme color and date shapes", () => {
    const valid = themeCreateSchema.safeParse({
      name: "Advent 2026",
      slug: "advent-2026",
      primaryColor: "#4C1D95",
      accentColor: "#C4B5FD",
      surfaceColor: "#FAF5FF",
    });

    expect(valid.success).toBe(true);
    expect(
      themeCreateSchema.safeParse({
        name: "Advent 2026",
        slug: "Advent 2026",
        primaryColor: "#4C1D95",
        accentColor: "#C4B5FD",
        surfaceColor: "#FAF5FF",
      }).success,
    ).toBe(false);
  });

  it("requires expectedUpdatedAt and allows meta fields to reach service checks", () => {
    expect(
      settingsUpdateSchema.safeParse({ churchName: "GKJW Mulyorejo" }).success,
    ).toBe(false);

    const parsed = settingsUpdateSchema.parse({
      metaTitle: "a".repeat(61),
      expectedUpdatedAt: new Date().toISOString(),
    });

    expect(parsed.metaTitle).toHaveLength(61);
    expect(
      footerUpdateSchema.safeParse({
        expectedUpdatedAt: new Date().toISOString(),
        footerAbout: "",
      }).data?.footerAbout,
    ).toBeNull();
  });
});
