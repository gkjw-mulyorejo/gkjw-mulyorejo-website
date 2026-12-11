import { z } from "zod";

const DRIVE_URL_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "drive.usercontent.google.com",
]);

const DRIVE_FILE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

export const googleDriveUrlSchema = z
  .string()
  .trim()
  .min(1, "Link Google Drive wajib diisi.")
  .max(1000, "Link Google Drive maksimal 1.000 karakter.")
  .url("Link Google Drive tidak valid.")
  .refine((value) => {
    try {
      const url = new URL(value);

      return (
        url.protocol === "https:" &&
        DRIVE_URL_HOSTS.has(url.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }, "Gunakan tautan Google Drive atau Google Docs dengan HTTPS.");

export function extractGoogleDriveFileId(value: string): string | null {
  try {
    const url = new URL(value);

    if (url.protocol !== "https:" || !DRIVE_URL_HOSTS.has(url.hostname)) {
      return null;
    }

    if (url.hostname === "docs.google.com") {
      return null;
    }

    const pathMatch = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/);
    const id = pathMatch?.[1] ?? url.searchParams.get("id");

    if (!id || !DRIVE_FILE_ID_PATTERN.test(id)) {
      return null;
    }

    return id;
  } catch {
    return null;
  }
}

export const googleDriveFileUrlSchema = googleDriveUrlSchema.refine(
  (value) => extractGoogleDriveFileId(value) !== null,
  "Gunakan tautan berkas Google Drive, bukan folder atau Google Docs.",
);
