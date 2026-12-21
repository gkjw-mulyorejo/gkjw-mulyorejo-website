import type { ContentStatus, ContentType } from "@/modules/content/schemas";
import {
  CONTENT_STATUSES,
  CONTENT_TYPES,
  contentListQuerySchema,
} from "@/modules/content/schemas";

export type ContentListFilters = {
  search?: string;
  type?: ContentType;
  status?: ContentStatus;
  categoryId?: string;
  dateFrom?: string;
  dateTo?: string;
  isFeatured?: boolean;
  page: number;
};

type RawSearchParams = Record<string, string | string[] | undefined>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseContentListFilters(
  raw: RawSearchParams,
): ContentListFilters {
  const candidate = {
    search: firstValue(raw.search)?.trim() || undefined,
    type: firstValue(raw.type),
    status: firstValue(raw.status),
    categoryId: firstValue(raw.categoryId),
    dateFrom: firstValue(raw.dateFrom),
    dateTo: firstValue(raw.dateTo),
    isFeatured: firstValue(raw.isFeatured),
    page: firstValue(raw.page),
  };
  const parsed = contentListQuerySchema.safeParse({
    ...(candidate.search ? { search: candidate.search } : {}),
    ...(candidate.type ? { type: candidate.type } : {}),
    ...(candidate.status ? { status: candidate.status } : {}),
    ...(candidate.categoryId ? { categoryId: candidate.categoryId } : {}),
    ...(candidate.dateFrom ? { dateFrom: candidate.dateFrom } : {}),
    ...(candidate.dateTo ? { dateTo: candidate.dateTo } : {}),
    ...(candidate.isFeatured ? { isFeatured: candidate.isFeatured } : {}),
    ...(candidate.page ? { page: candidate.page } : {}),
  });

  if (parsed.success) {
    return toFilters(parsed.data);
  }

  const fallback: ContentListFilters = { page: 1 };

  if (
    candidate.search &&
    candidate.search.length <= 100
  ) {
    fallback.search = candidate.search;
  }

  if (CONTENT_TYPES.includes(candidate.type as ContentType)) {
    fallback.type = candidate.type as ContentType;
  }

  if (CONTENT_STATUSES.includes(candidate.status as ContentStatus)) {
    fallback.status = candidate.status as ContentStatus;
  }

  if (candidate.categoryId && UUID_PATTERN.test(candidate.categoryId)) {
    fallback.categoryId = candidate.categoryId;
  }

  if (candidate.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(candidate.dateFrom)) {
    fallback.dateFrom = candidate.dateFrom;
  }

  if (candidate.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(candidate.dateTo)) {
    fallback.dateTo = candidate.dateTo;
  }

  if (candidate.isFeatured === "true") fallback.isFeatured = true;
  if (candidate.isFeatured === "false") fallback.isFeatured = false;

  const page = Number(candidate.page);
  if (Number.isInteger(page) && page >= 1) fallback.page = page;

  return fallback;
}

function toFilters(
  parsed: ReturnType<typeof contentListQuerySchema.parse>,
): ContentListFilters {
  return {
    ...(parsed.search ? { search: parsed.search } : {}),
    ...(parsed.type ? { type: parsed.type } : {}),
    ...(parsed.status?.[0] ? { status: parsed.status[0] } : {}),
    ...(parsed.categoryId ? { categoryId: parsed.categoryId } : {}),
    ...(parsed.dateFrom ? { dateFrom: parsed.dateFrom } : {}),
    ...(parsed.dateTo ? { dateTo: parsed.dateTo } : {}),
    ...(parsed.isFeatured === undefined ? {} : { isFeatured: parsed.isFeatured }),
    page: parsed.page,
  };
}

export function buildContentListHref(
  filters: ContentListFilters,
  page: number = filters.page,
): string {
  const params = new URLSearchParams();

  if (filters.search) params.set("search", filters.search);
  if (filters.type) params.set("type", filters.type);
  if (filters.status) params.set("status", filters.status);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.isFeatured !== undefined) {
    params.set("isFeatured", String(filters.isFeatured));
  }
  if (page > 1) params.set("page", String(page));

  const query = params.toString();
  return query ? `/cms/content?${query}` : "/cms/content";
}

export function hasContentListFilters(filters: ContentListFilters): boolean {
  return Boolean(
    filters.search ||
      filters.type ||
      filters.status ||
      filters.categoryId ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.isFeatured !== undefined,
  );
}
