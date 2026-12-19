import type { Prisma } from "../../../src/generated/prisma/client";
import { seedAdministrationFixtures } from "./administrations";
import { seedContactFixtures } from "./contact";
import { seedContentFixtures } from "./content";
import { resolveDevFixturesConfig } from "./config";
import { seedDocumentFixtures } from "./documents";
import { seedEventFixtures } from "./events";
import { seedFaqFixtures } from "./faq";
import { seedFinanceFixtures } from "./finance";
import { seedGalleryFixtures } from "./gallery";
import { seedMemberFixtures } from "./members";
import { seedMinistryFixtures } from "./ministries";
import { seedOrganizationFixtures } from "./organization";
import { todayWib } from "./common";
import { seedWorshipFixtures } from "./worship";

export type DevFixturesRunResult =
  | { status: "skipped"; reason: "production" | "disabled" }
  | {
      status: "seeded";
      created: Record<string, number>;
      total: number;
    };

export async function seedDevFixtures(
  tx: Prisma.TransactionClient,
  options: {
    source: Partial<Record<string, string>>;
    nodeEnv: string;
    actorId: string | null;
  },
): Promise<DevFixturesRunResult> {
  const config = resolveDevFixturesConfig(options.source, options.nodeEnv);

  if (!config.enabled) {
    return { status: "skipped", reason: config.reason };
  }

  if (!options.actorId) {
    throw new Error(
      "Fixture development memerlukan minimal satu pengguna aktif sebagai aktor.",
    );
  }

  const now = new Date();
  const ctx = {
    tx,
    actorId: options.actorId,
    now,
    today: todayWib(now),
  };

  const created = {
    faq: await seedFaqFixtures(ctx),
    content: await seedContentFixtures(ctx),
    gallery: await seedGalleryFixtures(ctx),
    members: await seedMemberFixtures(ctx),
    organization: await seedOrganizationFixtures(ctx),
    ministries: await seedMinistryFixtures(ctx),
    worship: await seedWorshipFixtures(ctx),
    events: await seedEventFixtures(ctx),
    administrations: await seedAdministrationFixtures(ctx),
    finance: await seedFinanceFixtures(ctx),
    documents: await seedDocumentFixtures(ctx),
    contact: await seedContactFixtures(ctx),
  };

  return {
    status: "seeded",
    created,
    total: Object.values(created).reduce((sum, value) => sum + value, 0),
  };
}
