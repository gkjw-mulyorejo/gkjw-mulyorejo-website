import type { Prisma } from "../../src/generated/prisma/client";
import { navigationSeedData, websiteSettingsSeedData } from "./data";

export async function seedWebsiteConfig(
  tx: Prisma.TransactionClient,
  actorId: string | null,
): Promise<{ settingsSeeded: boolean; navigationSeeded: number }> {
  let settingsSeeded = false;

  const existingSettings = await tx.websiteSettings.findUnique({
    where: { id: 1 },
    select: { id: true },
  });

  if (!existingSettings) {
    await tx.websiteSettings.create({
      data: {
        id: 1,
        ...websiteSettingsSeedData,
        updatedBy: actorId,
      },
    });
    settingsSeeded = true;
  }

  let navigationSeeded = 0;

  if (!actorId) {
    console.warn(
      "Seed navigasi website dilewati: belum ada pengguna aktif dengan akses konten.",
    );
    return { settingsSeeded, navigationSeeded };
  }

  for (const location of ["HEADER", "FOOTER"] as const) {
    const existingCount = await tx.navigationItem.count({ where: { location } });

    if (existingCount > 0) {
      continue;
    }

    const items = navigationSeedData.filter((item) => item.location === location);
    const idByKey = new Map<string, string>();

    for (const item of items.filter((row) => row.parentKey === null)) {
      const created = await tx.navigationItem.create({
        data: {
          location: item.location,
          parentId: null,
          groupLabel: item.groupLabel,
          groupOrder: item.groupOrder,
          label: item.label,
          linkType: item.linkType,
          url: item.url,
          target: item.target,
          sortOrder: item.sortOrder,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
      idByKey.set(item.key, created.id);
      navigationSeeded += 1;
    }

    for (const item of items.filter((row) => row.parentKey !== null)) {
      const parentId = item.parentKey ? idByKey.get(item.parentKey) : null;

      if (!parentId) {
        continue;
      }

      await tx.navigationItem.create({
        data: {
          location: item.location,
          parentId,
          groupLabel: item.groupLabel,
          groupOrder: item.groupOrder,
          label: item.label,
          linkType: item.linkType,
          url: item.url,
          target: item.target,
          sortOrder: item.sortOrder,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
      navigationSeeded += 1;
    }
  }

  return { settingsSeeded, navigationSeeded };
}
