import { z } from "zod";

export const NAVIGATION_LOCATIONS = ["HEADER", "FOOTER"] as const;
export const NAVIGATION_LINK_TYPES = ["INTERNAL", "EXTERNAL"] as const;
export const NAVIGATION_TARGETS = ["SELF", "BLANK"] as const;
export const ANNOUNCEMENT_STATUSES = [
  "active",
  "inactive",
  "scheduled",
  "expired",
] as const;
export const SOCIAL_PLATFORMS = [
  "FACEBOOK",
  "INSTAGRAM",
  "YOUTUBE",
  "TIKTOK",
  "WHATSAPP",
  "X",
] as const;

export type NavigationLocation = (typeof NAVIGATION_LOCATIONS)[number];
export type NavigationLinkType = (typeof NAVIGATION_LINK_TYPES)[number];
export type NavigationTarget = (typeof NAVIGATION_TARGETS)[number];
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

const booleanQuery = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean().optional());

const expectedUpdatedAtSchema = z
  .string()
  .datetime({ message: "expectedUpdatedAt harus berupa tanggal ISO 8601." });

const nullableText = (max: number, message: string) =>
  z.preprocess(
    (value) =>
      value === "" || value === null || (typeof value === "string" && value.trim() === "")
        ? null
        : value,
    z.string().trim().max(max, message).nullable().optional(),
  );

const optionalDateTime = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z.string().datetime({ message: "Tanggal tidak valid." }).nullable().optional(),
);

const requiredDateTime = z
  .string()
  .datetime({ message: "Tanggal tidak valid." });

const navigationParentId = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z.string().uuid("Induk menu tidak valid.").nullable().optional(),
);

const socialLinkSchema = z
  .object({
    platform: z.enum(SOCIAL_PLATFORMS, { message: "Platform sosial tidak valid." }),
    url: z.string().trim().max(2_000, "URL sosial tidak valid."),
  })
  .strict();

export const navigationListQuerySchema = z
  .object({
    location: z.enum(NAVIGATION_LOCATIONS, { message: "Lokasi navigasi wajib dipilih." }),
    includeInactive: booleanQuery.default(true),
  })
  .strict();

export const navigationCreateSchema = z
  .object({
    location: z.enum(NAVIGATION_LOCATIONS, { message: "Lokasi navigasi wajib dipilih." }),
    parentId: navigationParentId.default(null),
    groupLabel: nullableText(40, "Nama grup footer maksimal 40 karakter."),
    groupOrder: z.coerce.number().int().min(0).max(9).default(0),
    label: z
      .string()
      .trim()
      .min(1, "Label menu wajib diisi (1–50 karakter).")
      .max(50, "Label menu wajib diisi (1–50 karakter)."),
    linkType: z.enum(NAVIGATION_LINK_TYPES, { message: "Tipe tautan tidak valid." }),
    url: z.string().trim().min(1, "URL menu wajib diisi.").max(500, "URL menu maksimal 500 karakter."),
    target: z.enum(NAVIGATION_TARGETS).default("SELF"),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const navigationUpdateSchema = z
  .object({
    parentId: navigationParentId,
    groupLabel: nullableText(40, "Nama grup footer maksimal 40 karakter."),
    groupOrder: z.coerce.number().int().min(0).max(9).optional(),
    label: z
      .string()
      .trim()
      .min(1, "Label menu wajib diisi (1–50 karakter).")
      .max(50, "Label menu wajib diisi (1–50 karakter).")
      .optional(),
    linkType: z.enum(NAVIGATION_LINK_TYPES, { message: "Tipe tautan tidak valid." }).optional(),
    url: z.string().trim().min(1, "URL menu wajib diisi.").max(500).optional(),
    target: z.enum(NAVIGATION_TARGETS).optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.parentId !== undefined ||
      value.groupLabel !== undefined ||
      value.groupOrder !== undefined ||
      value.label !== undefined ||
      value.linkType !== undefined ||
      value.url !== undefined ||
      value.target !== undefined ||
      value.sortOrder !== undefined ||
      value.isActive !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const navigationReorderSchema = z
  .object({
    location: z.enum(NAVIGATION_LOCATIONS, { message: "Lokasi navigasi wajib dipilih." }),
    items: z
      .array(
        z
          .object({
            id: z.string().uuid("ID menu tidak valid."),
            parentId: navigationParentId,
            sortOrder: z.coerce.number().int().min(0).max(999),
          })
          .strict(),
      )
      .min(1, "Daftar menu wajib diisi.")
      .max(100),
  })
  .strict();

export const footerUpdateSchema = z
  .object({
    footerAbout: nullableText(300, "Teks footer maksimal 300 karakter."),
    footerCopyright: nullableText(120, "Teks copyright maksimal 120 karakter."),
    socialLinks: z.array(socialLinkSchema).max(20).optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.footerAbout !== undefined ||
      value.footerCopyright !== undefined ||
      value.socialLinks !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const announcementListQuerySchema = z
  .object({
    status: z.enum(ANNOUNCEMENT_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const announcementCreateSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(5, "Pesan pengumuman wajib diisi (5–200 karakter).")
      .max(200, "Pesan pengumuman wajib diisi (5–200 karakter)."),
    linkLabel: nullableText(40, "Label tautan maksimal 40 karakter."),
    linkUrl: nullableText(500, "URL tautan maksimal 500 karakter."),
    linkType: z.enum(NAVIGATION_LINK_TYPES).optional(),
    startsAt: requiredDateTime.optional(),
    endsAt: optionalDateTime,
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .strict();

export const announcementUpdateSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(5, "Pesan pengumuman wajib diisi (5–200 karakter).")
      .max(200, "Pesan pengumuman wajib diisi (5–200 karakter).")
      .optional(),
    linkLabel: nullableText(40, "Label tautan maksimal 40 karakter."),
    linkUrl: nullableText(500, "URL tautan maksimal 500 karakter."),
    linkType: z.enum(NAVIGATION_LINK_TYPES).nullable().optional(),
    startsAt: requiredDateTime.optional(),
    endsAt: optionalDateTime,
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.message !== undefined ||
      value.linkLabel !== undefined ||
      value.linkUrl !== undefined ||
      value.linkType !== undefined ||
      value.startsAt !== undefined ||
      value.endsAt !== undefined ||
      value.isActive !== undefined ||
      value.sortOrder !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Warna harus menggunakan format #RRGGBB.");

const themeSlugSchema = z
  .string()
  .trim()
  .min(3, "Slug tema tidak valid atau sudah dipakai.")
  .max(60, "Slug tema tidak valid atau sudah dipakai.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug tema tidak valid atau sudah dipakai.");

export const themeCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Nama tema wajib diisi (3–60 karakter).")
      .max(60, "Nama tema wajib diisi (3–60 karakter)."),
    slug: themeSlugSchema,
    description: nullableText(200, "Deskripsi tema maksimal 200 karakter."),
    primaryColor: colorSchema,
    accentColor: colorSchema,
    surfaceColor: colorSchema,
    startsAt: optionalDateTime,
    endsAt: optionalDateTime,
    isEnabled: z.boolean().default(false),
  })
  .strict();

export const themeUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Nama tema wajib diisi (3–60 karakter).")
      .max(60, "Nama tema wajib diisi (3–60 karakter).")
      .optional(),
    slug: themeSlugSchema.optional(),
    description: nullableText(200, "Deskripsi tema maksimal 200 karakter."),
    primaryColor: colorSchema.optional(),
    accentColor: colorSchema.optional(),
    surfaceColor: colorSchema.optional(),
    startsAt: optionalDateTime,
    endsAt: optionalDateTime,
    isEnabled: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.slug !== undefined ||
      value.description !== undefined ||
      value.primaryColor !== undefined ||
      value.accentColor !== undefined ||
      value.surfaceColor !== undefined ||
      value.startsAt !== undefined ||
      value.endsAt !== undefined ||
      value.isEnabled !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const themeHeroFormSchema = z
  .object({
    altText: z
      .string()
      .trim()
      .min(5, "Alt text wajib diisi (5–150 karakter).")
      .max(150, "Alt text wajib diisi (5–150 karakter)."),
  })
  .strict();

const nullablePhone = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z
    .string()
    .trim()
    .regex(/^[0-9+().\-\s]{7,20}$/, "Nomor telepon tidak valid.")
    .nullable()
    .optional(),
);

const nullableWhatsapp = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z
    .string()
    .trim()
    .regex(/^62[0-9]{7,13}$/, "Nomor WhatsApp tidak valid.")
    .nullable()
    .optional(),
);

const nullableEmail = z.preprocess(
  (value) => (value === "" || value === null ? null : value),
  z
    .string()
    .trim()
    .max(120, "Email maksimal 120 karakter.")
    .email("Email tidak valid.")
    .nullable()
    .optional(),
);

const nullableHttpsUrl = (message: string) =>
  z.preprocess(
    (value) => (value === "" || value === null ? null : value),
    z
      .string()
      .trim()
      .max(2_000, message)
      .url(message)
      .refine((value) => value.startsWith("https://"), message)
      .nullable()
      .optional(),
  );

export const settingsUpdateSchema = z
  .object({
    churchName: z
      .string()
      .trim()
      .min(3, "Nama gereja wajib diisi (3–120 karakter).")
      .max(120, "Nama gereja wajib diisi (3–120 karakter).")
      .optional(),
    tagline: nullableText(120, "Tagline maksimal 120 karakter."),
    description: nullableText(500, "Deskripsi maksimal 500 karakter."),
    address: z.preprocess(
      (value) => (value === "" || value === null ? null : value),
      z
        .string()
        .trim()
        .min(10, "Alamat wajib diisi (10–300 karakter).")
        .max(300, "Alamat wajib diisi (10–300 karakter).")
        .nullable()
        .optional(),
    ),
    phone: nullablePhone,
    whatsapp: nullableWhatsapp,
    email: nullableEmail,
    mapUrl: nullableHttpsUrl("URL peta tidak valid."),
    socialLinks: z.array(socialLinkSchema).max(20).optional(),
    footerAbout: nullableText(300, "Teks footer maksimal 300 karakter."),
    footerCopyright: nullableText(120, "Teks copyright maksimal 120 karakter."),
    metaTitle: nullableText(1_000, "Meta title tidak valid."),
    metaDescription: nullableText(1_000, "Meta description tidak valid."),
    timezone: z.literal("Asia/Jakarta", { message: "Zona waktu tidak didukung." }).optional(),
    expectedUpdatedAt: expectedUpdatedAtSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.churchName !== undefined ||
      value.tagline !== undefined ||
      value.description !== undefined ||
      value.address !== undefined ||
      value.phone !== undefined ||
      value.whatsapp !== undefined ||
      value.email !== undefined ||
      value.mapUrl !== undefined ||
      value.socialLinks !== undefined ||
      value.footerAbout !== undefined ||
      value.footerCopyright !== undefined ||
      value.metaTitle !== undefined ||
      value.metaDescription !== undefined ||
      value.timezone !== undefined,
    { message: "Tidak ada data yang diubah.", path: ["_root"] },
  );

export const logoUploadFormSchema = z
  .object({
    altText: z
      .string()
      .trim()
      .min(5, "Alt text logo wajib diisi (5–120 karakter).")
      .max(120, "Alt text logo wajib diisi (5–120 karakter)."),
  })
  .strict();

export type NavigationListQuery = z.infer<typeof navigationListQuerySchema>;
export type NavigationCreateInput = z.infer<typeof navigationCreateSchema>;
export type NavigationUpdateInput = z.infer<typeof navigationUpdateSchema>;
export type NavigationReorderInput = z.infer<typeof navigationReorderSchema>;
export type FooterUpdateInput = z.infer<typeof footerUpdateSchema>;
export type AnnouncementListQuery = z.infer<typeof announcementListQuerySchema>;
export type AnnouncementCreateInput = z.infer<typeof announcementCreateSchema>;
export type AnnouncementUpdateInput = z.infer<typeof announcementUpdateSchema>;
export type ThemeCreateInput = z.infer<typeof themeCreateSchema>;
export type ThemeUpdateInput = z.infer<typeof themeUpdateSchema>;
export type ThemeHeroFormInput = z.infer<typeof themeHeroFormSchema>;
export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
export type LogoUploadFormInput = z.infer<typeof logoUploadFormSchema>;
export type SocialLinkInput = z.infer<typeof socialLinkSchema>;
