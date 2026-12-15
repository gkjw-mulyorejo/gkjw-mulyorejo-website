import type { FaqRevisionAction, FaqStatus } from "./schemas";
import { renderFaqAnswerHtml } from "./rich-text";

export type FaqUserLike = {
  id: string;
  fullName: string;
};

export type FaqCategoryLike = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type FaqLike = {
  id: string;
  categoryId: string;
  question: string;
  answerHtml: string;
  answerText: string;
  status: FaqStatus;
  isFeatured: boolean;
  featuredOrder: number | null;
  publishedAt: Date | null;
  archivedAt: Date | null;
  archiveReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  category: Pick<FaqCategoryLike, "id" | "name" | "slug">;
  createdByUser?: FaqUserLike | null;
  updatedByUser?: FaqUserLike | null;
};

export type FaqRevisionLike = {
  id: string;
  revisionNumber: number;
  action: FaqRevisionAction;
  snapshot: unknown;
  createdAt: Date;
  changedByUser: FaqUserLike | null;
};

export type FaqSnapshot = {
  categoryId: string;
  question: string;
  answerHtml: string;
  answerText: string;
  status: FaqStatus;
  isFeatured: boolean;
  featuredOrder: number | null;
};

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function user(value: FaqUserLike | null | undefined) {
  return value ? { id: value.id, fullName: value.fullName } : null;
}

export function toFaqSnapshot(faq: {
  categoryId: string;
  question: string;
  answerHtml: string;
  answerText: string;
  status: FaqStatus;
  isFeatured: boolean;
  featuredOrder: number | null;
}): FaqSnapshot {
  return {
    categoryId: faq.categoryId,
    question: faq.question,
    answerHtml: faq.answerHtml,
    answerText: faq.answerText,
    status: faq.status,
    isFeatured: faq.isFeatured,
    featuredOrder: faq.featuredOrder,
  };
}

export function parseFaqSnapshot(value: unknown): FaqSnapshot {
  const candidate = value as Partial<FaqSnapshot> | null;

  if (
    !candidate ||
    typeof candidate.categoryId !== "string" ||
    typeof candidate.question !== "string" ||
    typeof candidate.answerHtml !== "string" ||
    typeof candidate.answerText !== "string" ||
    !["DRAFT", "PUBLISHED", "ARCHIVED"].includes(candidate.status ?? "") ||
    typeof candidate.isFeatured !== "boolean" ||
    (candidate.featuredOrder !== null &&
      (typeof candidate.featuredOrder !== "number" ||
        candidate.featuredOrder < 0 ||
        candidate.featuredOrder > 4))
  ) {
    throw new Error("Snapshot revisi FAQ tidak valid.");
  }

  return {
    categoryId: candidate.categoryId,
    question: candidate.question,
    answerHtml: candidate.answerHtml,
    answerText: candidate.answerText,
    status: candidate.status as FaqStatus,
    isFeatured: candidate.isFeatured,
    featuredOrder: candidate.featuredOrder ?? null,
  };
}

export function toFaqCategory(
  category: FaqCategoryLike,
  counts: { faqCount: number; publishedCount: number },
) {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    sortOrder: category.sortOrder,
    isActive: category.isActive,
    faqCount: counts.faqCount,
    publishedCount: counts.publishedCount,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
  };
}

export function toFaqSummary(faq: FaqLike) {
  return {
    id: faq.id,
    question: faq.question,
    category: {
      id: faq.category.id,
      name: faq.category.name,
      slug: faq.category.slug,
    },
    status: faq.status,
    isFeatured: faq.isFeatured,
    publishedAt: iso(faq.publishedAt),
    updatedAt: faq.updatedAt.toISOString(),
  };
}

export function toFaqDetail(faq: FaqLike, revisionNumber: number) {
  return {
    id: faq.id,
    category: {
      id: faq.category.id,
      name: faq.category.name,
      slug: faq.category.slug,
    },
    question: faq.question,
    answerHtml: renderFaqAnswerHtml(faq.answerHtml),
    answerText: faq.answerText,
    status: faq.status,
    isFeatured: faq.isFeatured,
    featuredOrder: faq.featuredOrder,
    publishedAt: iso(faq.publishedAt),
    archivedAt: iso(faq.archivedAt),
    archiveReason: faq.archiveReason,
    createdBy: user(faq.createdByUser),
    updatedBy: user(faq.updatedByUser),
    revisionNumber,
    updatedAt: faq.updatedAt.toISOString(),
  };
}

export function toFaqRevisionSummary(revision: FaqRevisionLike) {
  return {
    id: revision.id,
    revisionNumber: revision.revisionNumber,
    action: revision.action,
    changedBy: user(revision.changedByUser),
    createdAt: revision.createdAt.toISOString(),
  };
}

export function toFaqRevisionDetail(revision: FaqRevisionLike) {
  return {
    ...toFaqRevisionSummary(revision),
    snapshot: revision.snapshot,
  };
}

export function toPublicFaqItem(faq: FaqLike) {
  return {
    id: faq.id,
    question: faq.question,
    answerHtml: renderFaqAnswerHtml(faq.answerHtml),
    publishedAt: iso(faq.publishedAt),
    anchor: `faq-${faq.id}`,
  };
}

export function toFeaturedFaqItem(faq: FaqLike) {
  return {
    id: faq.id,
    question: faq.question,
    answerHtml: renderFaqAnswerHtml(faq.answerHtml),
    category: {
      name: faq.category.name,
      slug: faq.category.slug,
    },
  };
}
