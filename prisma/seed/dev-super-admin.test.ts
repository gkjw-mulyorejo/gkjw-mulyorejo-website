import { describe, expect, it } from "vitest";
import { resolveDevSuperAdminConfig } from "./dev-super-admin";

const validEnv = {
  SEED_SUPER_ADMIN_USERNAME: "Super_Admin",
  SEED_SUPER_ADMIN_EMAIL: "Super_Admin@Example.com",
  SEED_SUPER_ADMIN_PASSWORD: "Rahasia123456",
};

describe("resolveDevSuperAdminConfig", () => {
  it("melewati seed di production meski variabel terisi", () => {
    expect(resolveDevSuperAdminConfig(validEnv, "production")).toEqual({
      enabled: false,
      reason: "production",
    });
  });

  it("melewati seed bila semua variabel kosong", () => {
    expect(resolveDevSuperAdminConfig({}, "development")).toEqual({
      enabled: false,
      reason: "missing",
    });
  });

  it("menolak variabel yang hanya terisi sebagian", () => {
    expect(() =>
      resolveDevSuperAdminConfig(
        { SEED_SUPER_ADMIN_USERNAME: "super_admin" },
        "development",
      ),
    ).toThrow(/SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_PASSWORD/);
  });

  it("menormalkan username dan email ke huruf kecil", () => {
    expect(resolveDevSuperAdminConfig(validEnv, "development")).toEqual({
      enabled: true,
      config: {
        username: "super_admin",
        email: "super_admin@example.com",
        password: "Rahasia123456",
      },
    });
  });

  it("menolak password lemah tanpa membocorkan nilainya", () => {
    let message = "";

    try {
      resolveDevSuperAdminConfig(
        { ...validEnv, SEED_SUPER_ADMIN_PASSWORD: "pendek" },
        "development",
      );
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("Password minimal 12 karakter");
    expect(message).not.toContain("pendek");
  });
});
