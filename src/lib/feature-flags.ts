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
