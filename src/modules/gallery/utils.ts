import {
  GALLERY_MIME_TYPES,
  type GalleryMimeType,
} from "./schemas";

const JAKARTA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const EXTENSION_BY_MIME: Record<GalleryMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function slugifyGalleryTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

export function isValidGallerySlug(value: string): boolean {
  return (
    value.length >= 3 &&
    value.length <= 120 &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value)
  );
}

export function galleryToday(now: Date = new Date()): string {
  return JAKARTA_DATE.format(now);
}

export function isFutureDocumentationDate(
  value: string,
  now: Date = new Date(),
): boolean {
  return value > galleryToday(now);
}

export function dateOnlyToUtc(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function dateOnlyFromDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function galleryAspectRatio(width: number, height: number): number {
  return Number((width / height).toFixed(4));
}

export function isGalleryAspectRatioValid(width: number, height: number): boolean {
  const ratio = galleryAspectRatio(width, height);
  return ratio >= 0.99 && ratio <= 1.01;
}

export function galleryMimeExtension(mimeType: string): string | null {
  if (!(GALLERY_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return null;
  }

  return EXTENSION_BY_MIME[mimeType as GalleryMimeType];
}

export function galleryStorageKey(publicId: string, mimeType: string): string {
  const extension = galleryMimeExtension(mimeType);

  if (!extension) {
    throw new Error(`Tipe MIME galeri tidak didukung: ${mimeType}`);
  }

  return `${publicId}.${extension}`;
}

export function galleryCloudinaryVariant(
  url: string,
  width: number,
  height: number,
): string {
  const marker = "/upload/";
  const index = url.indexOf(marker);

  if (index === -1) {
    return url;
  }

  const transformation = `w_${width},h_${height},c_fill`;

  return `${url.slice(0, index + marker.length)}${transformation}/${url.slice(index + marker.length)}`;
}
