import { PermintaanItem, PermintaanStatus } from "@/types/permintaan";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export interface DbServiceRequestInvoice {
  id: string;
  invoice_number: string;
  status: string;
  created_at?: string | null;
  paid_at?: string | null;
}

export interface DbServiceRequestQuotation {
  id: string;
  quotation_number: string;
  status: string;
  total_amount?: number | string | null;
  created_at?: string | null;
  sent_at?: string | null;
  approved_at?: string | null;
  invoices?: DbServiceRequestInvoice | null;
}

export interface DbServiceRequestProductService {
  id: string;
  name: string;
  unit?: string | null;
  price?: number | string | null;
  type?: string | null;
}

export interface DbServiceRequestRow {
  id: string;
  request_number?: string | null;
  partner_id: string;
  customer_id?: string | null;
  product_service_id?: string | null;
  customer_name: string;
  customer_email?: string | null;
  customer_phone: string;
  title: string;
  description?: string | null;
  status: string;
  created_at: string;
  updated_at?: string;
  customers?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
  } | null;
  products_services?: DbServiceRequestProductService | null;
  quotation_id?: string | null;
  quotations?: DbServiceRequestQuotation | null;
}

export interface SubmitM5ServiceRequestInput {
  partner_id: string;
  product_service_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_phone: string;
  title: string;
  description?: string;
  serviceKey?: string;
}

export type SubmitM5ServiceRequestResult =
  | { ok: true; status: number; item: PermintaanItem; raw: DbServiceRequestRow }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      fields: Record<string, string> | null;
    };

export interface LocalQuotationLink {
  id: string;
  quotation_number: string;
  permintaan_id?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PMT_NUMBER_REGEX = /^PMT-\d{6}-\d+$/i;
const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const QUOTATION_ADDED_STORAGE_KEY = "araya_added_quotations_v5";
const QUOTATION_DELETED_STORAGE_KEY = "araya_deleted_quotations_v5";

export function isUuid(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function isServiceRequestApiId(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) || PMT_NUMBER_REGEX.test(trimmed);
}

function deriveInitials(name: string): string {
  const clean = name.replace(/^(PT|CV|UD)\s+/i, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (clean.slice(0, 2) || "CS").toUpperCase();
}

const WIB_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatPermintaanDateTimeWib(isoStr?: string | null): { date: string; time: string } {
  if (!isoStr) return { date: "-", time: "-" };
  const d = new Date(isoStr);
  if (!Number.isFinite(d.getTime())) return { date: "-", time: "-" };
  const parts = WIB_DATE_TIME_FORMATTER.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || "";
  const day = Number(get("day"));
  const monthIdx = Number(get("month")) - 1;
  const year = get("year");
  const hh = get("hour") === "24" ? "00" : get("hour");
  const mm = get("minute");
  const date = `${day} ${MONTHS_ID[monthIdx] || ""} ${year}`.trim();
  return { date, time: `${hh}.${mm} WIB` };
}

/**
 * Memetakan baris tabel `service_requests` dari API `/api/m4/v1/service-requests`
 * ke struktur UI `PermintaanItem`.
 */
export function mapDbServiceRequestToPermintaan(row: DbServiceRequestRow): PermintaanItem {
  const normalizedRawStatus = String(row.status || "").trim().toLowerCase();
  const status: PermintaanStatus =
    normalizedRawStatus === "sudah_ditawarkan" ||
    normalizedRawStatus === "quoted" ||
    Boolean(row.quotations)
      ? "Sudah ditawarkan"
      : "Baru";

  const { date, time } = formatPermintaanDateTimeWib(row.created_at);
  const officialNumber = row.request_number?.trim() || "";
  const shortCode = officialNumber || (isUuid(row.id) ? `SR-${row.id.slice(0, 8).toUpperCase()}` : row.id);
  const customerName = row.customers?.name || row.customer_name || "Customer";
  const customerPhone = row.customers?.phone || row.customer_phone || "";
  const customerEmail = row.customers?.email || row.customer_email || "";
  const linkedServiceId = row.product_service_id || row.products_services?.id || undefined;
  const linkedServiceName = row.products_services?.name?.trim() || "Konsultasi jasa umum";

  return {
    id: row.id,
    requestNumber: officialNumber || undefined,
    displayCode: shortCode,
    ticketId: shortCode,
    title: row.title,
    customerName,
    customerInitials: deriveInitials(customerName),
    customerAvatarBg: "bg-blue-100 text-blue-700",
    customerId: row.customer_id || row.customers?.id || undefined,
    customerEmail,
    whatsapp: normalizeInitialIndonesianPhone(customerPhone),
    productServiceId: linkedServiceId,
    serviceName: linkedServiceName,
    serviceCode: "",
    date,
    time,
    status,
    message: row.description?.trim() || row.title,
    source: "Katalog Publik",
    scope: "Sesuai kebutuhan permintaan customer",
    contactPerson: customerName,
    contactRole: customerEmail || "Pelanggan dari katalog publik",
    industry: customerEmail ? `Email: ${customerEmail}` : "Pelanggan dari katalog publik",
    createdAt: row.created_at,
    quotationId: row.quotations?.id || row.quotation_id || undefined,
    quotationNumber: row.quotations?.quotation_number,
    quotationStatus: row.quotations?.status,
    quotationCreatedAt: row.quotations?.created_at || undefined,
    quotationSentAt: row.quotations?.sent_at || undefined,
    quotationApprovedAt: row.quotations?.approved_at || undefined,
    invoiceId: row.quotations?.invoices?.id,
    invoiceNumber: row.quotations?.invoices?.invoice_number,
    invoiceStatus: row.quotations?.invoices?.status,
    invoiceCreatedAt: row.quotations?.invoices?.created_at || undefined,
  };
}

/**
 * Menggabungkan daftar permintaan dari API database dengan data lokal tanpa duplikasi ID.
 */
export function mergeServiceRequestsWithLocal(
  dbItems: PermintaanItem[],
  localItems: PermintaanItem[]
): PermintaanItem[] {
  const dbIds = new Set(dbItems.map((i) => i.id.toLowerCase()));
  return [...dbItems, ...localItems.filter((i) => !dbIds.has(i.id.toLowerCase()))];
}

/**
 * Membaca penawaran baru yang aktif (belum dihapus) dari sessionStorage lokal.
 */
export function getLocalActiveAddedQuotations(): LocalQuotationLink[] {
  if (typeof window === "undefined") return [];
  try {
    const addedRaw = sessionStorage.getItem(QUOTATION_ADDED_STORAGE_KEY);
    const deletedRaw = sessionStorage.getItem(QUOTATION_DELETED_STORAGE_KEY);
    const added: unknown = addedRaw ? JSON.parse(addedRaw) : [];
    const deleted: unknown = deletedRaw ? JSON.parse(deletedRaw) : [];
    if (!Array.isArray(added)) return [];
    const deletedSet = new Set(Array.isArray(deleted) ? deleted.map((d) => String(d)) : []);
    return added.filter(
      (entry): entry is LocalQuotationLink =>
        Boolean(
          entry &&
            typeof entry === "object" &&
            typeof (entry as LocalQuotationLink).id === "string" &&
            typeof (entry as LocalQuotationLink).quotation_number === "string" &&
            !deletedSet.has((entry as LocalQuotationLink).id) &&
            !deletedSet.has((entry as LocalQuotationLink).quotation_number)
        )
    );
  } catch {
    return [];
  }
}

/**
 * Menerapkan overlay status "Sudah ditawarkan" ke data DB HANYA bila terdapat
 * penawaran lokal aktif yang benar-benar dibuat untuk permintaan tersebut.
 */
export function applyLocalQuotationOverlayToRequests(
  dbItems: PermintaanItem[],
  localQuotations: LocalQuotationLink[]
): PermintaanItem[] {
  const byPermintaanId = new Map<string, LocalQuotationLink>();
  for (const quo of localQuotations) {
    if (quo.permintaan_id) {
      byPermintaanId.set(quo.permintaan_id.toLowerCase(), quo);
    }
  }
  return dbItems.map((dbItem) => {
    const matchedQuo = byPermintaanId.get(dbItem.id.toLowerCase());
    if (matchedQuo && dbItem.status === "Baru") {
      return {
        ...dbItem,
        status: "Sudah ditawarkan",
        quotationId: dbItem.quotationId || matchedQuo.id,
        quotationNumber: dbItem.quotationNumber || matchedQuo.quotation_number,
      };
    }
    return dbItem;
  });
}

/**
 * Membangun tautan tombol "Buat penawaran" sesuai kontrak PRO-310 / UC-03.
 */
export function buildCreateQuotationHref(item: Pick<PermintaanItem, "id">): string {
  return `/penawaran/tambah?request_id=${encodeURIComponent(item.id)}`;
}

export interface PermintaanProgressState {
  isOffered: boolean;
  isSent: boolean;
  isApproved: boolean;
  hasInvoice: boolean;
  isInvoicePaid: boolean;
}

/**
 * Menghitung progres aktual 4 tahap (Penawaran -> WhatsApp -> Persetujuan -> Invoice)
 * sepenuhnya dari status & timestamp database permintaan, penawaran, dan invoice terkait.
 */
export function resolvePermintaanProgress(item: PermintaanItem): PermintaanProgressState {
  const quoStatus = String(item.quotationStatus || "").trim().toLowerCase();
  const invStatus = String(item.invoiceStatus || "").trim().toUpperCase();
  const hasInvoice = Boolean(item.invoiceId || item.invoiceNumber);
  const isApproved =
    hasInvoice ||
    Boolean(item.quotationApprovedAt) ||
    quoStatus === "disetujui" ||
    quoStatus === "approved" ||
    quoStatus === "accepted";
  const isSent =
    isApproved ||
    Boolean(item.quotationSentAt) ||
    quoStatus === "terkirim" ||
    quoStatus === "sent";
  const isOffered =
    isSent ||
    item.status === "Sudah ditawarkan" ||
    Boolean(item.quotationId || item.quotationNumber);
  const isInvoicePaid = hasInvoice && (invStatus === "PAID" || invStatus === "LUNAS");

  return { isOffered, isSent, isApproved, hasInvoice, isInvoicePaid };
}

/**
 * Menentukan tautan & label penawaran terkait saat permintaan sudah berstatus "Sudah ditawarkan".
 */
export function resolveLinkedQuotationLink(
  item: Pick<PermintaanItem, "id" | "quotationId" | "quotationNumber">
): { href: string; label: string } | null {
  if (item.quotationId || item.quotationNumber) {
    const target = item.quotationId || item.quotationNumber!;
    return {
      href: `/penawaran/lihat/${encodeURIComponent(target)}`,
      label: item.quotationNumber || "Penawaran terkait",
    };
  }
  if (/^PMT-\d+$/i.test(item.id)) {
    const derived = item.id.replace(/^PMT-/i, "PNW-");
    return {
      href: `/penawaran/lihat/${encodeURIComponent(derived)}`,
      label: derived,
    };
  }
  return null;
}
