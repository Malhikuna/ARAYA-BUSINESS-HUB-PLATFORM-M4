/**
 * Feature flag halaman Invoice & Order.
 * Terbuka secara default sesuai PRD/BRD v4.2 (UC-06 & UC-08); hanya terkunci jika
 * `NEXT_PUBLIC_ENABLE_INVOICE_ORDER` secara eksplisit disetel ke `"false"`.
 */
export function isInvoiceOrderEnabled(
  envValue: string | undefined = process.env.NEXT_PUBLIC_ENABLE_INVOICE_ORDER
): boolean {
  return envValue?.trim().toLowerCase() !== "false";
}

/**
 * Feature flag lokal khusus tombol Dark/Light Mode di mesin dev + branch `test/*`.
 * Terkunci mati (false) di production, mesin tanpa `.env.local`, dan branch non-`test/*` (seperti `develop`/`main`).
 */
export function isLocalThemeToggleEnabled(
  envFlag: string | undefined = process.env.NEXT_PUBLIC_ENABLE_LOCAL_THEME_TOGGLE,
  gitBranch: string | undefined = process.env.NEXT_PUBLIC_LOCAL_GIT_BRANCH,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (nodeEnv !== "development") return false;
  if (envFlag?.trim().toLowerCase() !== "true") return false;
  return Boolean(gitBranch && /^test\//.test(gitBranch.trim()));
}
