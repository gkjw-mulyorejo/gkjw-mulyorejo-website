export type LoginHistoryResult = "SUCCESS" | "FAILED" | "BLOCKED";

export type LoginHistoryFilters = {
  result?: LoginHistoryResult;
  dateFrom?: string;
  dateTo?: string;
  page: number;
};

type RawSearchParams = Record<string, string | string[] | undefined>;

const RESULTS: LoginHistoryResult[] = ["SUCCESS", "FAILED", "BLOCKED"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseLoginHistoryFilters(
  raw: RawSearchParams,
): LoginHistoryFilters {
  const result = firstValue(raw.result);
  const dateFrom = firstValue(raw.dateFrom);
  const dateTo = firstValue(raw.dateTo);
  const page = Number(firstValue(raw.page));

  return {
    ...(RESULTS.includes(result as LoginHistoryResult)
      ? { result: result as LoginHistoryResult }
      : {}),
    ...(dateFrom && DATE_PATTERN.test(dateFrom) ? { dateFrom } : {}),
    ...(dateTo && DATE_PATTERN.test(dateTo) ? { dateTo } : {}),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}
