import { describe, expect, it } from "vitest";
import {
  contrastRatioWithWhite,
  effectiveAnnouncementStatus,
  hasSufficientContrast,
  isValidNavigationUrl,
  replaceCopyrightYear,
  resolveEffectiveThemeId,
} from "./utils";

describe("Website config utils", () => {
  it("validates internal and external navigation URLs", () => {
    expect(isValidNavigationUrl("INTERNAL", "/berita")).toBe(true);
    expect(isValidNavigationUrl("INTERNAL", "berita")).toBe(false);
    expect(isValidNavigationUrl("INTERNAL", "//evil.com")).toBe(false);
    expect(isValidNavigationUrl("INTERNAL", "/cms/website")).toBe(false);
    expect(isValidNavigationUrl("EXTERNAL", "https://example.com")).toBe(true);
    expect(isValidNavigationUrl("EXTERNAL", "http://example.com")).toBe(false);
    expect(isValidNavigationUrl("EXTERNAL", "javascript:alert(1)")).toBe(false);
  });

  it("calculates contrast against white", () => {
    expect(hasSufficientContrast("#4C1D95")).toBe(true);
    expect(hasSufficientContrast("#FFFFFF")).toBe(false);
    expect(contrastRatioWithWhite("#000000")).toBeCloseTo(21, 1);
  });

  it("resolves announcement effective status", () => {
    const now = new Date("2026-12-20T00:00:00Z");
    const base = { isActive: true, startsAt: new Date("2026-12-19T00:00:00Z"), endsAt: null };

    expect(effectiveAnnouncementStatus(base, now)).toBe("ACTIVE");
    expect(effectiveAnnouncementStatus({ ...base, startsAt: new Date("2026-12-21T00:00:00Z") }, now)).toBe("SCHEDULED");
    expect(effectiveAnnouncementStatus({ ...base, endsAt: new Date("2026-12-20T00:00:00Z") }, now)).toBe("EXPIRED");
    expect(effectiveAnnouncementStatus({ ...base, isActive: false }, now)).toBe("INACTIVE");
  });

  it("prioritizes forced theme, then active schedule", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    const scheduled = {
      id: "scheduled",
      forceActive: false,
      isEnabled: true,
      startsAt: new Date("2026-12-01T00:00:00Z"),
      endsAt: new Date("2026-12-31T00:00:00Z"),
    };
    const forced = {
      id: "forced",
      forceActive: true,
      isEnabled: false,
      startsAt: null,
      endsAt: null,
    };

    expect(resolveEffectiveThemeId([scheduled], now)).toBe("scheduled");
    expect(resolveEffectiveThemeId([scheduled, forced], now)).toBe("forced");
    expect(resolveEffectiveThemeId([scheduled], new Date("2027-01-01T00:00:00Z"))).toBeNull();
  });

  it("replaces the copyright year token", () => {
    expect(replaceCopyrightYear("© {year} GKJW", new Date("2026-06-01T00:00:00Z"))).toBe(
      "© 2026 GKJW",
    );
  });
});
