/**
 * Feature flag lokal untuk membuka halaman penuh Invoice & Order.
 * Default false agar environment develop/staging menampilkan halaman Coming Soon
 * hingga finalisasi desain Figma selesai.
 */
export function isInvoiceOrderEnabled(
  envValue: string | undefined = process.env.NEXT_PUBLIC_ENABLE_INVOICE_ORDER
): boolean {
  return envValue?.trim().toLowerCase() === "true";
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
