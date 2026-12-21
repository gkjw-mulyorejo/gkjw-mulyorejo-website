export type ContentTypeKey = "NEWS" | "ANNOUNCEMENT" | "DEVOTIONAL" | "PAGE";
export type ContentStatusKey = "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
export type ContentRevisionActionKey =
  | "CREATED"
  | "UPDATED"
  | "PUBLISHED"
  | "SCHEDULED"
  | "SCHEDULE_CANCELLED"
  | "ARCHIVED"
  | "RESTORED"
  | "SEO_UPDATED";

export const CONTENT_TYPE_LABELS: Record<ContentTypeKey, string> = {
  NEWS: "Berita",
  ANNOUNCEMENT: "Pengumuman",
  DEVOTIONAL: "Renungan",
  PAGE: "Halaman",
};

export const CONTENT_STATUS_LABELS: Record<ContentStatusKey, string> = {
  DRAFT: "Draf",
  SCHEDULED: "Terjadwal",
  PUBLISHED: "Terbit",
  ARCHIVED: "Diarsipkan",
};

export const CONTENT_REVISION_ACTION_LABELS: Record<
  ContentRevisionActionKey,
  string
> = {
  CREATED: "Dibuat",
  UPDATED: "Diubah",
  PUBLISHED: "Diterbitkan",
  SCHEDULED: "Dijadwalkan",
  SCHEDULE_CANCELLED: "Jadwal dibatalkan",
  ARCHIVED: "Diarsipkan",
  RESTORED: "Dipulihkan",
  SEO_UPDATED: "SEO diperbarui",
};
