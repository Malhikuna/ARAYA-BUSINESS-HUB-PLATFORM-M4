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
