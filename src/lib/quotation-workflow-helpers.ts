import { Customer } from "@/types/customer";
import { PermintaanItem } from "@/types/permintaan";
import { ProductItem } from "@/types/product";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";
import { getAuthSessionToken } from "@/lib/auth/auth-session";
import { initialCustomers, getStoredCustomers } from "@/lib/data/mock-customers";
import { initialProducts, getStoredProducts } from "@/lib/data/mock-products";
import { formatRupiah } from "@/lib/format";
import { formatTanggalIndo } from "@/lib/quotation-helpers";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { normalizeWhatsAppDigits } from "@/components/permintaan/whatsapp-url";
import { formatPermintaanDateTimeWib } from "@/lib/data/service-requests-mappers";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DEFAULT_QUOTATION_PPN_RATE = 0;

export interface ApiServiceRequestPrefillRow {
  id: string;
  request_number?: string | null;
  customer_id?: string | null;
  product_service_id?: string | null;
  customer_name: string;
  customer_email?: string | null;
  customer_phone: string;
  title: string;
  description?: string | null;
  status: string;
  created_at?: string;
  customers?: { id?: string; name?: string; email?: string; phone?: string } | null;
  products_services?: { id?: string; name?: string; unit?: string | null; price?: number | string | null } | null;
  quotations?: { id?: string; quotation_number?: string; status?: string } | null;
}

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function formatRequestDisplayCode(id: string): string {
  return isUuid(id) ? `SR-${id.slice(0, 8).toUpperCase()}` : id;
}

/**
 * Normalisasi nomor WhatsApp (08..., 8..., +62..., 62...) menggunakan helper terpusat.
 */
export function normalizeWhatsAppTo62(phone?: string | null): string {
  return normalizeWhatsAppDigits(phone);
}

/**
 * Menghitung PPN per baris menggunakan pembulatan Round-Half-Up berbasis BigInt (NFR-04).
 */
export function calculateLinePpnRupiah(lineSubtotal: number, taxRate: number): number {
  if (lineSubtotal <= 0 || taxRate <= 0) return 0;
  const subtotalBig = BigInt(Math.round(lineSubtotal));
  const rateBasisPoints = BigInt(Math.round(taxRate * 100));
  const numerator = subtotalBig * rateBasisPoints + BigInt(5000);
  return Number(numerator / BigInt(10000));
}

/**
 * Menyusun tautan WhatsApp https://wa.me/62... berisi ringkasan penawaran (tanpa login Customer — PRD v4.2).
 */
export function buildCustomerApprovalWhatsAppUrl(params: {
  phone?: string | null;
  customerName: string;
  senderName: string;
  quotationId: string;
  quotationNumber: string;
  title: string;
  totalAmount: number;
  validUntil?: string;
  origin?: string;
}): string | null {
  const normalizedPhone = normalizeWhatsAppTo62(params.phone);
  if (!normalizedPhone || normalizedPhone.length < 10) return null;

  const titleSegment = params.title?.trim() ? ` untuk *${params.title.trim()}*` : "";
  const validUntilSegment = params.validUntil
    ? `, berlaku sampai ${formatTanggalIndo(params.validUntil)}`
    : "";
  const lines = [
    `Halo ${params.customerName || "Pelanggan"},`,
    `Berikut penawaran *${params.quotationNumber}*${titleSegment} dengan total *${formatRupiah(params.totalAmount)}*${validUntilSegment}.`,
    "Silakan tinjau PDF penawaran terlampir dan balas pesan ini jika Anda menyetujui penawaran agar kami dapat menerbitkan invoice.",
    "Terima kasih.",
  ];
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}

/**
 * Mengunci daftar katalog hanya untuk Jasa berstatus Aktif milik Partner (BR-13 & M4-US2-AC4).
 */
export function filterActivePartnerServices(products: ProductItem[]): ProductItem[] {
  return products.filter((p) => p.category === "Jasa" && p.status === "Aktif");
}

export function loadInitialQuotationCustomers(): Customer[] {
  try {
    const stored = getStoredCustomers();
    const parsed: Customer[] = typeof stored === "string" ? JSON.parse(stored) : stored;
    return Array.isArray(parsed) && parsed.length > 0
      ? [...initialCustomers, ...parsed.filter((p) => !initialCustomers.some((i) => i.id === p.id))]
      : initialCustomers;
  } catch {
    return initialCustomers;
  }
}

export function loadInitialActiveServices(): ProductItem[] {
  try {
    const parsed: ProductItem[] = JSON.parse(getStoredProducts());
    const merged =
      Array.isArray(parsed) && parsed.length > 0
        ? [...parsed, ...initialProducts.filter((i) => !parsed.some((p) => p.id === i.id))]
        : initialProducts;
    return filterActivePartnerServices(merged);
  } catch {
    return filterActivePartnerServices(initialProducts);
  }
}

export function resolveQuotationAuthHeader(
  options?: { allowMockFallback?: boolean; storedToken?: string | null }
): string | undefined {
  if (options?.storedToken === undefined && typeof window !== "undefined") {
    return resolveClientBearerHeader({ allowMockFallback: options?.allowMockFallback });
  }
  let token = options?.storedToken;
  if (token === undefined && typeof window !== "undefined") {
    token = getAuthSessionToken();
  }
  if (token && token.trim()) return `Bearer ${token.trim()}`;
  const allowMock =
    options?.allowMockFallback ??
    (process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true" ||
      process.env.NODE_ENV !== "production");
  if (!allowMock) return undefined;
  if (typeof window !== "undefined") {
    return resolveClientBearerHeader({ allowMockFallback: allowMock, storedToken: token ?? null });
  }
  return "Bearer mock-partner-token";
}

export function mapServiceRequestRowToPrefill(row: ApiServiceRequestPrefillRow): PermintaanItem {
  const rawStatus = String(row.status || "").trim().toLowerCase();
  const isOffered = rawStatus === "sudah_ditawarkan" || rawStatus === "quoted" || Boolean(row.quotations?.id);
  const customerName = row.customers?.name || row.customer_name || "Customer";
  const customerPhone = row.customers?.phone || row.customer_phone || "";
  const customerEmail = row.customers?.email || row.customer_email || "";
  const clean = customerName.replace(/^(PT|CV|UD)\s+/i, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (clean.slice(0, 2) || "CS").toUpperCase();
  const officialNumber = row.request_number?.trim() || "";
  const shortCode = officialNumber || formatRequestDisplayCode(row.id);

  const { date, time } = formatPermintaanDateTimeWib(row.created_at);

  return {
    id: row.id,
    requestNumber: officialNumber || undefined,
    displayCode: shortCode,
    ticketId: shortCode,
    title: row.title,
    customerName,
    customerInitials: initials,
    customerAvatarBg: "bg-blue-100 text-blue-700",
    customerId: row.customer_id || row.customers?.id || undefined,
    whatsapp: normalizeInitialIndonesianPhone(customerPhone),
    productServiceId: row.product_service_id || row.products_services?.id || undefined,
    serviceName: row.products_services?.name?.trim() || "Konsultasi jasa umum",
    serviceCode: "",
    date,
    time,
    status: isOffered ? "Sudah ditawarkan" : "Baru",
    message: row.description?.trim() || row.title,
    source: "Katalog Publik",
    scope: "Sesuai kebutuhan permintaan customer",
    contactPerson: customerName,
    contactRole: customerEmail || "Pelanggan dari katalog publik",
    industry: customerEmail ? `Email: ${customerEmail}` : "Pelanggan dari katalog publik",
    createdAt: row.created_at || new Date().toISOString(),
    quotationId: row.quotations?.id,
    quotationNumber: row.quotations?.quotation_number || row.quotations?.id,
  };
}
