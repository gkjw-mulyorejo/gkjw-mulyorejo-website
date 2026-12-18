import type { Prisma } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/modules/auth/password";
import { z } from "zod";

const ENV_KEYS = [
  "SEED_SUPER_ADMIN_USERNAME",
  "SEED_SUPER_ADMIN_EMAIL",
  "SEED_SUPER_ADMIN_PASSWORD",
] as const;

const seedSuperAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter.")
    .max(20, "Username maksimal 20 karakter.")
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
      "Username hanya boleh memuat huruf, angka, titik, garis bawah, dan tanda hubung.",
    )
    .transform((value) => value.toLowerCase()),
  email: z
    .string()
    .trim()
    .max(254, "Email maksimal 254 karakter.")
    .email("Format email tidak valid.")
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(12, "Password minimal 12 karakter.")
    .max(128, "Password maksimal 128 karakter.")
    .regex(/[A-Za-z]/, "Password harus memuat huruf.")
    .regex(/[0-9]/, "Password harus memuat angka."),
});

export type DevSuperAdminConfig = z.infer<typeof seedSuperAdminSchema>;

export type DevSuperAdminConfigResult =
  | { enabled: false; reason: "production" | "missing" }
  | { enabled: true; config: DevSuperAdminConfig };

export type DevSuperAdminSeedResult =
  | { status: "skipped"; reason: "production" | "missing" }
  | { status: "seeded"; outcome: "created" | "updated" | "unchanged"; userId: string; username: string };

export function resolveDevSuperAdminConfig(
  source: Partial<Record<string, string>>,
  nodeEnv: string,
): DevSuperAdminConfigResult {
  if (nodeEnv === "production") {
    return { enabled: false, reason: "production" };
  }

  const values = ENV_KEYS.map((key) => (source[key] ?? "").trim());

  if (values.every((value) => value === "")) {
    return { enabled: false, reason: "missing" };
  }

  const missing = ENV_KEYS.filter((_, index) => values[index] === "");

  if (missing.length > 0) {
    throw new Error(`Seed Super Admin development tidak lengkap: ${missing.join(", ")} wajib diisi.`);
  }

  const parsed = seedSuperAdminSchema.safeParse({
    username: source.SEED_SUPER_ADMIN_USERNAME,
    email: source.SEED_SUPER_ADMIN_EMAIL,
    password: source.SEED_SUPER_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    const messages = parsed.error.issues.map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "seed";
      return `${field}: ${issue.message}`;
    });
    throw new Error(`Seed Super Admin development tidak valid: ${messages.join("; ")}`);
  }

  return { enabled: true, config: parsed.data };
}

export async function seedDevSuperAdmin(
  tx: Prisma.TransactionClient,
  options: {
    source?: Partial<Record<string, string>>;
    nodeEnv?: string;
  } = {},
): Promise<DevSuperAdminSeedResult> {
  const source = options.source ?? process.env;
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const resolved = resolveDevSuperAdminConfig(source, nodeEnv);

  if (!resolved.enabled) {
    return { status: "skipped", reason: resolved.reason };
  }

  const { username, email, password } = resolved.config;
  const superAdminRole = await tx.role.findUnique({
    where: { code: "super_admin" },
    select: { id: true },
  });

  if (!superAdminRole) {
    throw new Error("Role super_admin belum tersedia saat seed Super Admin development.");
  }

  const [byUsername, byEmail] = await Promise.all([
    tx.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        email: true,
        status: true,
        activatedAt: true,
        passwordHash: true,
        deactivatedAt: true,
        deactivationReason: true,
      },
    }),
    tx.user.findUnique({
      where: { email },
      select: { id: true, username: true, email: true },
    }),
  ]);

  if (byUsername && byEmail && byUsername.id !== byEmail.id) {
    throw new Error(
      "Seed Super Admin development gagal: username dan email sudah dipakai akun berbeda.",
    );
  }

  const existing = byUsername ?? null;

  if (existing && existing.email !== email) {
    throw new Error(
      "Seed Super Admin development gagal: username sudah dipakai dengan email berbeda.",
    );
  }

  if (!existing && byEmail) {
    throw new Error(
      "Seed Super Admin development gagal: email sudah dipakai dengan username berbeda.",
    );
  }

  const now = new Date();

  if (!existing) {
    const passwordHash = await hashPassword(password);
    const created = await tx.user.create({
      data: {
        username,
        email,
        fullName: "Super Admin",
        passwordHash,
        status: "ACTIVE",
        activatedAt: now,
      },
      select: { id: true, username: true },
    });

    await tx.userRole.create({
      data: {
        userId: created.id,
        roleId: superAdminRole.id,
      },
    });

    return {
      status: "seeded",
      outcome: "created",
      userId: created.id,
      username: created.username,
    };
  }

  const existingRole = await tx.userRole.findUnique({
    where: {
      userId_roleId: {
        userId: existing.id,
        roleId: superAdminRole.id,
      },
    },
    select: { id: true },
  });

  const needsActivation =
    existing.status !== "ACTIVE" ||
    !existing.activatedAt ||
    existing.deactivatedAt !== null ||
    existing.deactivationReason !== null;
  const needsPassword = !existing.passwordHash;
  const needsRole = !existingRole;

  if (needsActivation || needsPassword || needsRole) {
    await tx.user.update({
      where: { id: existing.id },
      data: {
        ...(needsActivation
          ? {
              status: "ACTIVE",
              activatedAt: existing.activatedAt ?? now,
              deactivatedAt: null,
              deactivationReason: null,
            }
          : {}),
        ...(needsPassword ? { passwordHash: await hashPassword(password) } : {}),
      },
    });

    if (needsRole) {
      await tx.userRole.create({
        data: {
          userId: existing.id,
          roleId: superAdminRole.id,
        },
      });
    }

    return {
      status: "seeded",
      outcome: "updated",
      userId: existing.id,
      username: existing.username,
    };
  }

  return {
    status: "seeded",
    outcome: "unchanged",
    userId: existing.id,
    username: existing.username,
  };
}
