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
