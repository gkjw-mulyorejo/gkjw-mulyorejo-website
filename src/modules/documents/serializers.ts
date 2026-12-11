import { formatDateOnly } from "@/modules/members/normalize";
import {
  DOCUMENT_MIME_EXTENSIONS,
  type DocumentCategory,
  type DocumentStatus,
  type DocumentVisibility,
} from "./schemas";

export type DocumentUserLike = {
  id: string;
  fullName: string;
};

export type DocumentVersionLike = {
  id: string;
  documentId: string;
  versionNumber: number;
  isCurrent: boolean;
  originalFilename: string | null;
  driveUrl: string;
  driveFileId: string;
  mimeType: string;
  sizeBytes: number | null;
  changeNote: string | null;
  createdAt: Date;
  uploadedByUser: DocumentUserLike | null;
};

export type DocumentLike = {
  id: string;
  documentNumber: string | null;
  category: DocumentCategory;
  title: string;
  description: string | null;
  documentDate: Date;
  visibility: DocumentVisibility;
  status: DocumentStatus;
  administrationId: string | null;
  tags: string[];
  metadata: unknown;
  issuedAt: Date | null;
  archivedAt: Date | null;
  archiveReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdByUser?: DocumentUserLike | null;
  updatedByUser?: DocumentUserLike | null;
};

export function documentFilename(title: string, mimeType: string): string {
  const safeTitle =
    title
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 120) || "dokumen";
  const extension =
    DOCUMENT_MIME_EXTENSIONS[
      mimeType as keyof typeof DOCUMENT_MIME_EXTENSIONS
    ] ?? "bin";

  return `${safeTitle}.${extension}`;
}

export function toDocumentVersion(version: DocumentVersionLike) {
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    isCurrent: version.isCurrent,
    originalFilename: version.originalFilename,
    driveUrl: version.driveUrl,
    mimeType: version.mimeType,
    sizeBytes: version.sizeBytes,
    changeNote: version.changeNote,
    uploadedBy: version.uploadedByUser
      ? {
          id: version.uploadedByUser.id,
          fullName: version.uploadedByUser.fullName,
        }
      : null,
    createdAt: version.createdAt.toISOString(),
  };
}

export function toDocumentSummary(
  document: DocumentLike,
  currentVersion: DocumentVersionLike | null,
) {
  return {
    id: document.id,
    documentNumber: document.documentNumber,
    category: document.category,
    title: document.title,
    visibility: document.visibility,
    status: document.status,
    documentDate: formatDateOnly(document.documentDate),
    currentVersion: currentVersion
      ? {
          mimeType: currentVersion.mimeType,
          sizeBytes: currentVersion.sizeBytes,
        }
      : null,
  };
}

export function toDocumentDetail(
  document: DocumentLike,
  versions: DocumentVersionLike[],
) {
  const current = versions.find((version) => version.isCurrent) ?? null;

  return {
    id: document.id,
    documentNumber: document.documentNumber,
    category: document.category,
    title: document.title,
    description: document.description,
    documentDate: formatDateOnly(document.documentDate),
    visibility: document.visibility,
    status: document.status,
    tags: document.tags,
    metadata: document.metadata,
    administrationId: document.administrationId,
    issuedAt: document.issuedAt ? document.issuedAt.toISOString() : null,
    archivedAt: document.archivedAt ? document.archivedAt.toISOString() : null,
    archiveReason: document.archiveReason,
    currentVersion: current ? toDocumentVersion(current) : null,
    versions: versions.map(toDocumentVersion),
    versionsCount: versions.length,
    createdBy: document.createdByUser
      ? {
          id: document.createdByUser.id,
          fullName: document.createdByUser.fullName,
        }
      : null,
    updatedBy: document.updatedByUser
      ? {
          id: document.updatedByUser.id,
          fullName: document.updatedByUser.fullName,
        }
      : null,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

export function toPublicDocumentList(
  document: DocumentLike,
  currentVersion: DocumentVersionLike,
) {
  return {
    id: document.id,
    documentNumber: document.documentNumber,
    category: document.category,
    title: document.title,
    description: document.description,
    documentDate: formatDateOnly(document.documentDate),
    tags: document.tags,
    version: {
      versionNumber: currentVersion.versionNumber,
      mimeType: currentVersion.mimeType,
      sizeBytes: currentVersion.sizeBytes,
    },
    downloadUrl: `/api/v1/public/documents/${document.id}/download`,
  };
}

export function toPublicDocumentDetail(
  document: DocumentLike,
  currentVersion: DocumentVersionLike,
) {
  return {
    ...toPublicDocumentList(document, currentVersion),
    issuedAt: document.issuedAt ? document.issuedAt.toISOString() : null,
  };
}
