export type PaginationToken = number | "ellipsis-left" | "ellipsis-right";

/**
 * Menghasilkan daftar token nomor halaman dengan smart ellipsis agar jumlah
 * tombol halaman selalu ringkas (maks. 7 token) meskipun totalPages puluhan/ratusan.
 *
 * Contoh untuk 15 halaman:
 * - Hal 1..3  -> [1, 2, 3, 4, "ellipsis-right", 15]
 * - Hal 7     -> [1, "ellipsis-left", 6, 7, 8, "ellipsis-right", 15]
 * - Hal 13..15 -> [1, "ellipsis-left", 12, 13, 14, 15]
 */
export function buildPaginationRange(
  currentPage: number,
  totalPages: number
): PaginationToken[] {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage) || 1), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, idx) => idx + 1);
  }

  if (safeCurrent <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis-right", safeTotal];
  }

  if (safeCurrent >= safeTotal - 3) {
    return [1, "ellipsis-left", safeTotal - 4, safeTotal - 3, safeTotal - 2, safeTotal - 1, safeTotal];
  }

  return [
    1,
    "ellipsis-left",
    safeCurrent - 1,
    safeCurrent,
    safeCurrent + 1,
    "ellipsis-right",
    safeTotal,
  ];
}

/**
 * Mem-parsing input "Loncat ke halaman" (Jump-to-Page) dengan clamping aman ke [1..totalPages].
 */
export function parseJumpPageInput(raw: string, totalPages: number): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed)) return null;
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  return Math.min(Math.max(1, parsed), safeTotal);
}

/**
 * Menghitung halaman tujuan ketika user mengklik tombol elipsis (`...`).
 */
export function getEllipsisJumpTarget(
  token: "ellipsis-left" | "ellipsis-right",
  currentPage: number,
  totalPages: number,
  step = 5
): number {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage) || 1), safeTotal);
  if (token === "ellipsis-left") {
    return Math.max(1, safeCurrent - step);
  }
  return Math.min(safeTotal, safeCurrent + step);
}

export interface FetchAllPaginatedOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
  pageLimit?: number;
  maxPages?: number;
  fallbackError: string;
}

export type FetchAllPaginatedResult<T> =
  | { ok: true; rows: T[] }
  | { ok: false; status: number; json: unknown; message: string };

/**
 * Mengambil seluruh halaman endpoint daftar terpaginasi (limit default 100, maks. 10 halaman).
 * Berhenti lebih awal saat jumlah item < pageLimit agar respons 1 halaman hanya memanggil fetch 1x.
 */
export async function fetchAllPaginatedPages<T = unknown>(
  options: FetchAllPaginatedOptions
): Promise<FetchAllPaginatedResult<T>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const pageLimit = options.pageLimit ?? 100;
  const maxPages = options.maxPages ?? 10;
  const sep = options.baseUrl.includes("?") ? "&" : "?";
  const allRows: T[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= maxPages) {
    const res = await fetchImpl(`${options.baseUrl}${sep}page=${page}&limit=${pageLimit}`, {
      headers: options.headers,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const apiMsg =
        json && typeof json === "object" && "error" in json
          ? (json as { error?: { message?: unknown } }).error?.message
          : undefined;
      return {
        ok: false,
        status: res.status,
        json,
        message: typeof apiMsg === "string" && apiMsg.trim() ? apiMsg.trim() : options.fallbackError,
      };
    }
    const payload = json as { success?: unknown; data?: unknown; meta?: Record<string, unknown> } | null;
    if (!payload?.success || !Array.isArray(payload.data)) {
      return { ok: false, status: res.status, json, message: options.fallbackError };
    }
    const pageRows = payload.data as T[];
    allRows.push(...pageRows);
    const rawTotalPages = Number(payload.meta?.totalPages ?? payload.meta?.total_pages ?? 1);
    totalPages = Number.isFinite(rawTotalPages) && rawTotalPages >= 1 ? rawTotalPages : 1;
    if (pageRows.length < pageLimit) break;
    page += 1;
  }

  return { ok: true, rows: allRows };
}
