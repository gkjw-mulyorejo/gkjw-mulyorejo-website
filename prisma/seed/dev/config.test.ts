import { describe, expect, it } from "vitest";
import { resolveDevFixturesConfig } from "./config";

describe("resolveDevFixturesConfig", () => {
  it("melewati fixture di production meski flag aktif", () => {
    expect(
      resolveDevFixturesConfig({ SEED_DEV_FIXTURES: "true" }, "production"),
    ).toEqual({ enabled: false, reason: "production" });
  });

  it("melewati fixture bila flag tidak diisi atau bukan true", () => {
    expect(resolveDevFixturesConfig({}, "development")).toEqual({
      enabled: false,
      reason: "disabled",
    });
    expect(
      resolveDevFixturesConfig({ SEED_DEV_FIXTURES: "false" }, "development"),
    ).toEqual({ enabled: false, reason: "disabled" });
  });

  it("mengaktifkan fixture di luar production saat flag true", () => {
    expect(
      resolveDevFixturesConfig({ SEED_DEV_FIXTURES: " TRUE " }, "test"),
    ).toEqual({ enabled: true });
  });
});
