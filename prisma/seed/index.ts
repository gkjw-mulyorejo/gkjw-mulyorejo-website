import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { env } from "../../src/lib/env";
import {
  administrationTypeSeedData,
  contentCategorySeedData,
  contentTagSeedData,
  documentNumberRuleSeedData,
  faqCategorySeedData,
  financeCategorySeedData,
  financeCoaSeedData,
  memberCategorySeedData,
  ministryCategorySeedData,
  organizationPositionSeedData,
  permissionSeedData,
  roleSeedData,
  worshipCategorySeedData,
} from "./data";
import {
  notificationRuleSeedData,
  notificationTemplateSeedData,
  seedNotifications,
} from "./notifications";
import { seedDevSuperAdmin } from "./dev-super-admin";
import { seedDevFixtures } from "./dev";
import { seedWebsiteConfig } from "./website-config";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

function timeOnlyToUtc(value: string): Date {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

function splitPermissionCode(code: string): { module: string; action: string } {
  const separator = code.indexOf(".");

  if (separator <= 0) {
    throw new Error(`Kode permission tidak valid: ${code}`);
  }

  return {
    module: code.slice(0, separator),
    action: code.slice(separator + 1),
  };
}

async function main(): Promise<void> {
  const roleByCode = new Map<string, { id: string }>();
  const permissionByCode = new Map<string, { id: string }>();
  let faqCategoryCount = 0;
  let contentCategoryCount = 0;
  let websiteSettingsSeeded = false;
  let websiteNavigationSeeded = 0;
  let devSuperAdminSummary = "";
  let devFixturesSummary = "";

  await prisma.$transaction(
    async (tx) => {
      for (const role of roleSeedData) {
        const saved = await tx.role.upsert({
          where: { code: role.code },
          create: {
            code: role.code,
            name: role.name,
            description: role.description,
            isSystem: role.isSystem,
          },
          update: {
            name: role.name,
            description: role.description,
            isSystem: role.isSystem,
          },
        });

        roleByCode.set(saved.code, saved);
      }

      for (const permission of permissionSeedData) {
        const { module, action } = splitPermissionCode(permission.code);
        const saved = await tx.permission.upsert({
          where: { code: permission.code },
          create: {
            code: permission.code,
            module,
            action,
            description: permission.description,
          },
          update: {
            module,
            action,
            description: permission.description,
          },
        });

        permissionByCode.set(saved.code, saved);
      }

      await tx.rolePermission.deleteMany({
        where: {
          role: {
            code: {
              in: roleSeedData.map((role) => role.code),
            },
          },
        },
      });

      const rolePermissions = permissionSeedData.flatMap((permission) => {
        const savedPermission = permissionByCode.get(permission.code);

        if (!savedPermission) {
          throw new Error(
            `Permission tidak ditemukan setelah upsert: ${permission.code}`,
          );
        }

        return permission.roles.map((roleCode) => {
          const savedRole = roleByCode.get(roleCode);

          if (!savedRole) {
            throw new Error(`Role tidak ditemukan setelah upsert: ${roleCode}`);
          }

          return {
            roleId: savedRole.id,
            permissionId: savedPermission.id,
          };
        });
      });

      if (rolePermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: rolePermissions,
          skipDuplicates: true,
        });
      }

      for (const category of memberCategorySeedData) {
        await tx.memberCategory.upsert({
          where: { code: category.code },
          create: {
            code: category.code,
            name: category.name,
            description: category.description,
            sortOrder: category.sortOrder,
          },
          update: {
            name: category.name,
            description: category.description,
            sortOrder: category.sortOrder,
          },
        });
      }

      for (const type of administrationTypeSeedData) {
        await tx.administrationType.upsert({
          where: { code: type.code },
          create: {
            code: type.code,
            name: type.name,
            description: type.description,
            requiresNumber: type.requiresNumber,
            sortOrder: type.sortOrder,
          },
          update: {
            name: type.name,
            description: type.description,
            requiresNumber: type.requiresNumber,
            sortOrder: type.sortOrder,
          },
        });
      }

      for (const rule of documentNumberRuleSeedData) {
        const existing = await tx.documentNumberRule.findUnique({
          where: { category: rule.category },
          select: { id: true },
        });

        if (!existing) {
          await tx.documentNumberRule.create({
            data: {
              category: rule.category,
              code: rule.code,
              format: rule.format,
              resetPeriod: rule.resetPeriod,
            },
          });
        }
      }

      for (const category of contentCategorySeedData) {
        await tx.contentCategory.upsert({
          where: { slug: category.slug },
          create: {
            name: category.name,
            slug: category.slug,
            sortOrder: category.sortOrder,
          },
          update: {
            name: category.name,
            sortOrder: category.sortOrder,
          },
        });
        contentCategoryCount += 1;
      }

      for (const tag of contentTagSeedData) {
        await tx.contentTag.upsert({
          where: { slug: tag.slug },
          create: tag,
          update: { name: tag.name },
        });
      }

      const devSuperAdmin = await seedDevSuperAdmin(tx, {
        source: process.env,
        nodeEnv: env.NODE_ENV,
      });

      if (devSuperAdmin.status === "seeded") {
        const label =
          devSuperAdmin.outcome === "created"
            ? "dibuat"
            : devSuperAdmin.outcome === "updated"
              ? "diperbarui"
              : "sudah ada";
        devSuperAdminSummary = `, Super Admin development ${label} (${devSuperAdmin.username})`;
      }

      const faqActor = await tx.user.findFirst({
        where: {
          status: "ACTIVE",
          roles: {
            some: {
              role: {
                code: {
                  in: ["super_admin", "admin_gereja", "pengelola_konten"],
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      if (!faqActor) {
        console.warn(
          "Seed kategori FAQ dilewati: belum ada pengguna aktif dengan akses konten.",
        );
      } else {
        for (const category of faqCategorySeedData) {
          await tx.faqCategory.upsert({
            where: { slug: category.slug },
            create: {
              name: category.name,
              slug: category.slug,
              sortOrder: category.sortOrder,
              createdBy: faqActor.id,
              updatedBy: faqActor.id,
            },
            update: {
              name: category.name,
              sortOrder: category.sortOrder,
              updatedBy: faqActor.id,
            },
          });
          faqCategoryCount += 1;
        }
      }

      const websiteSeed = await seedWebsiteConfig(tx, faqActor?.id ?? null);
      websiteSettingsSeeded = websiteSeed.settingsSeeded;
      websiteNavigationSeeded = websiteSeed.navigationSeeded;

      for (const category of ministryCategorySeedData) {
        await tx.ministryCategory.upsert({
          where: { code: category.code },
          create: {
            code: category.code,
            name: category.name,
            description: category.description,
            sortOrder: category.sortOrder,
          },
          update: {
            name: category.name,
            description: category.description,
            sortOrder: category.sortOrder,
          },
        });
      }

      for (const category of worshipCategorySeedData) {
        await tx.worshipCategory.upsert({
          where: { code: category.code },
          create: {
            code: category.code,
            name: category.name,
            description: category.description,
            defaultDay: category.defaultDay,
            defaultTime: timeOnlyToUtc(category.defaultTime),
            sortOrder: category.sortOrder,
          },
          update: {
            name: category.name,
            description: category.description,
            defaultDay: category.defaultDay,
            defaultTime: timeOnlyToUtc(category.defaultTime),
            sortOrder: category.sortOrder,
          },
        });
      }

      for (const position of organizationPositionSeedData) {
        await tx.organizationPosition.upsert({
          where: { code: position.code },
          create: {
            code: position.code,
            name: position.name,
            description: position.description,
            level: position.level,
            maxHolders: position.maxHolders,
            isPublic: position.isPublic,
            sortOrder: position.sortOrder,
          },
          update: {
            name: position.name,
            description: position.description,
            level: position.level,
            maxHolders: position.maxHolders,
            isPublic: position.isPublic,
            sortOrder: position.sortOrder,
          },
        });
      }

      for (const coa of financeCoaSeedData) {
        await tx.chartOfAccount.upsert({
          where: { code: coa.code },
          create: {
            code: coa.code,
            name: coa.name,
            accountType: coa.accountType,
            normalBalance: coa.normalBalance,
            isPostable: coa.isPostable,
            isSystem: coa.isSystem,
          },
          update: {
            name: coa.name,
            accountType: coa.accountType,
            normalBalance: coa.normalBalance,
            isPostable: coa.isPostable,
            isSystem: coa.isSystem,
          },
        });
      }

      for (const coa of financeCoaSeedData) {
        if (coa.parentCode) {
          const parent = await tx.chartOfAccount.findUniqueOrThrow({ where: { code: coa.parentCode } });
          await tx.chartOfAccount.update({ where: { code: coa.code }, data: { parentId: parent.id } });
        }
      }

      for (const category of financeCategorySeedData) {
        const coa = await tx.chartOfAccount.findUniqueOrThrow({ where: { code: category.coaCode } });
        await tx.transactionCategory.upsert({
          where: { code: category.code },
          create: {
            code: category.code,
            name: category.name,
            type: category.type,
            coaAccountId: coa.id,
            sortOrder: category.sortOrder,
          },
          update: {
            name: category.name,
            type: category.type,
            coaAccountId: coa.id,
            sortOrder: category.sortOrder,
          },
        });
      }

      const currentYear = new Date().getFullYear();
      for (const year of [currentYear - 1, currentYear, currentYear + 1]) {
        for (let month = 1; month <= 12; month += 1) {
          await tx.financialPeriod.upsert({
            where: { periodYear_periodMonth: { periodYear: year, periodMonth: month } },
            create: { periodYear: year, periodMonth: month, status: "OPEN" },
            update: {},
          });
        }
      }

      await seedNotifications(tx);

      const devFixtures = await seedDevFixtures(tx, {
        source: process.env,
        nodeEnv: env.NODE_ENV,
        actorId: faqActor?.id ?? null,
      });

      if (devFixtures.status === "seeded") {
        devFixturesSummary = `, fixture development dibuat ${devFixtures.total} data`;
      }
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

  if (devSuperAdminSummary === "" && env.NODE_ENV !== "production") {
    console.warn(
      "Seed Super Admin development dilewati: isi SEED_SUPER_ADMIN_USERNAME, SEED_SUPER_ADMIN_EMAIL, dan SEED_SUPER_ADMIN_PASSWORD untuk membuat akun awal.",
    );
  }

  console.log(
    `Seed selesai: ${roleSeedData.length} role, ${permissionSeedData.length} permission, ${memberCategorySeedData.length} kategori anggota, ${administrationTypeSeedData.length} jenis administrasi, ${documentNumberRuleSeedData.length} aturan nomor dokumen, ${faqCategoryCount} kategori FAQ, ${contentCategoryCount} kategori konten, ${contentTagSeedData.length} tag konten, ${ministryCategorySeedData.length} kategori komisi, ${worshipCategorySeedData.length} kategori ibadah, ${organizationPositionSeedData.length} posisi organisasi, ${financeCoaSeedData.length} COA, ${financeCategorySeedData.length} kategori transaksi, ${notificationTemplateSeedData.length} template notifikasi, ${notificationRuleSeedData.length} rule notifikasi, website settings ${websiteSettingsSeeded ? "dibuat" : "sudah ada"}, ${websiteNavigationSeeded} item navigasi website, periode 3 tahun${devSuperAdminSummary}${devFixturesSummary}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Seed gagal", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
