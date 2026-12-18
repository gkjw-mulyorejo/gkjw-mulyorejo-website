import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, ApiClientError } from "./client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("mengembalikan envelope sukses termasuk meta", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse({
          data: [{ id: "m1" }],
          meta: { page: 1, total: 1, totalPages: 1 },
        }),
      );

    const result = await apiFetch<{ id: string }[]>("/api/v1/members");

    expect(result.data).toEqual([{ id: "m1" }]);
    expect(result.meta).toEqual({ page: 1, total: 1, totalPages: 1 });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/members",
      expect.objectContaining({ method: "GET", credentials: "same-origin" }),
    );
  });

  it("menyisipkan token CSRF dan JSON body pada mutasi", async () => {
    vi.stubGlobal("document", {
      cookie: "gkjw_csrf=csrf%20token; other=value",
    });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ data: { id: "new" } }, 201));

    await apiFetch("/api/v1/members", {
      method: "POST",
      body: { fullName: "Budi" },
    });

    const [, init] = fetchMock.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);

    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ fullName: "Budi" }));
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("x-csrf-token")).toBe("csrf token");
  });

  it("memetakan error envelope ke ApiClientError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Data yang dikirim tidak valid.",
            details: [
              { field: "fullName", code: "MBR_NAME_REQUIRED", message: "Wajib diisi." },
            ],
            requestId: "req_1",
          },
        },
        422,
      ),
    );

    const error = await apiFetch("/api/v1/members", {
      method: "POST",
      body: { fullName: "" },
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
      requestId: "req_1",
      details: [
        { field: "fullName", code: "MBR_NAME_REQUIRED", message: "Wajib diisi." },
      ],
    });
  });

  it("menangani respons 204 tanpa body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 204 }),
    );

    const result = await apiFetch<void>("/api/v1/auth/logout", {
      method: "POST",
    });

    expect(result).toEqual({ data: undefined });
  });

  it("memetakan kegagalan jaringan ke NETWORK_ERROR", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));

    await expect(apiFetch("/api/v1/members")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});
