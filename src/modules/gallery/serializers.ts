import {
  dateOnlyFromDate,
  galleryCloudinaryVariant,
} from "./utils";

export type GalleryUserLike = {
  id: string;
  fullName: string;
};

export type GalleryImageLike = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  documentationDate: Date;
  storageKey: string;
  publicId: string | null;
  url: string;
  originalFilename: string | null;
  altText: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  aspectRatio: { toString(): string } | number;
  sortOrder: number;
  isPublished: boolean;
  publishedAt: Date | null;
  consentConfirmed: boolean;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  uploadedByUser?: GalleryUserLike | null;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export function galleryImageVariants(url: string) {
  return {
    url,
    thumb: galleryCloudinaryVariant(url, 400, 400),
    card: galleryCloudinaryVariant(url, 800, 800),
    detail: galleryCloudinaryVariant(url, 1200, 1200),
    og: galleryCloudinaryVariant(url, 1200, 1200),
  };
}

export function toGalleryImageSummary(item: GalleryImageLike) {
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    documentationDate: dateOnlyFromDate(item.documentationDate),
    isPublished: item.isPublished,
    image: {
      thumb: galleryCloudinaryVariant(item.url, 400, 400),
    },
    createdAt: item.createdAt.toISOString(),
  };
}

export function toGalleryImage(item: GalleryImageLike) {
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    description: item.description,
    documentationDate: dateOnlyFromDate(item.documentationDate),
    altText: item.altText,
    width: item.width,
    height: item.height,
    aspectRatio: Number(item.aspectRatio),
    sortOrder: item.sortOrder,
    isPublished: item.isPublished,
    publishedAt: iso(item.publishedAt),
    consentConfirmed: item.consentConfirmed,
    image: galleryImageVariants(item.url),
    uploadedBy: item.uploadedByUser
      ? { id: item.uploadedByUser.id, fullName: item.uploadedByUser.fullName }
      : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export function toPublicGalleryImage(item: GalleryImageLike) {
  return {
    title: item.title,
    slug: item.slug,
    description: item.description,
    documentationDate: dateOnlyFromDate(item.documentationDate),
    altText: item.altText,
    width: item.width,
    height: item.height,
    image: {
      card: galleryCloudinaryVariant(item.url, 800, 800),
      detail: galleryCloudinaryVariant(item.url, 1200, 1200),
    },
  };
}

export function toPublicGalleryDetail(item: GalleryImageLike) {
  const ogImage = galleryCloudinaryVariant(item.url, 1200, 1200);

  return {
    title: item.title,
    slug: item.slug,
    description: item.description,
    documentationDate: dateOnlyFromDate(item.documentationDate),
    altText: item.altText,
    image: {
      detail: galleryCloudinaryVariant(item.url, 1200, 1200),
      og: ogImage,
    },
    seo: {
      title: `${item.title} — Galeri`,
      description: item.description?.trim() ? item.description : item.title,
      ogImage,
    },
  };
}
