export type ApiMeta = {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  [key: string]: unknown;
};

export type ApiErrorDetail = {
  field?: string;
  code: string;
  message: string;
};

export type ApiSuccessPayload<T> = {
  data: T;
  meta?: ApiMeta;
};

export type ApiErrorPayload = {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
};
