import {
  CanonicalInvoiceStatus,
  InvoiceRecord,
  InvoiceStatus,
  OrderProcessGuardResult,
  OrderRecord,
  OrderStatus,
} from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Default jatuh tempo invoice sesuai ketetapan System Analyst: 7 hari kalender sejak terbit. */
export const DEFAULT_INVOICE_DUE_DAYS = 7;

export const FALLBACK_TRACK_INSTRUCTION =
  "Buka menu Lacak pesanan di Araya Business Hub dan masukkan kode lacak di atas.";

export function normalizeInvoiceStatus(status?: string | null): CanonicalInvoiceStatus {
  const lower = String(status || "").trim().toLowerCase();
  return lower === "paid" || lower === "lunas" ? "PAID" : "UNPAID";
}

export function getInvoiceStatusLabel(status?: string | null): "Lunas" | "Belum lunas" {
  return normalizeInvoiceStatus(status) === "PAID" ? "Lunas" : "Belum lunas";
}

export function normalizeOrderStatus(status?: string | null): OrderStatus {
  const lower = String(status || "").trim().toLowerCase();
  if (lower === "selesai" || lower === "completed" || lower === "done") return "selesai";
  if (lower === "diproses" || lower === "processing" || lower === "in_progress") return "diproses";
  return "baru";
}

export function getOrderStatusLabel(status?: string | null): "Baru" | "Diproses" | "Selesai" {
  const canonical = normalizeOrderStatus(status);
  if (canonical === "selesai") return "Selesai";
  if (canonical === "diproses") return "Diproses";
  return "Baru";
}

/**
 * Guard progres Order Partner (UC-08 / BR-09):
 * Semua order baru terbentuk setelah invoice Lunas (BR-08, U-01), sehingga:
 * - Order Baru dapat langsung diproses ke Diproses.
 * - Order Diproses dapat dilanjutkan ke Selesai.
 * - Order Selesai bersifat final dan terkunci (BR-09).
 */
export function evaluateOrderProcessGuard(
  order: Pick<OrderRecord, "status">
): OrderProcessGuardResult {
  const status = normalizeOrderStatus(order.status);

  if (status === "selesai") {
    return {
      canProcess: false,
      canComplete: false,
      isFinal: true,
      blockedByUnpaidInvoice: false,
      reason: "Order sudah selesai dan tidak dapat diubah lagi (BR-09).",
    };
  }

  if (status === "baru") {
    return {
      canProcess: true,
      canComplete: false,
      isFinal: false,
      blockedByUnpaidInvoice: false,
      reason: null,
    };
  }

  return {
    canProcess: false,
    canComplete: true,
    isFinal: false,
    blockedByUnpaidInvoice: false,
    reason: null,
  };
}

export function getNextOrderStatus(current: OrderStatus): OrderStatus | null {
  const normalized = normalizeOrderStatus(current);
  if (normalized === "baru") return "diproses";
  if (normalized === "diproses") return "selesai";
  return null;
}

export function formatDateId(dateInput?: string | null): string {
  if (!dateInput) return "-";
  const d = new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return dateInput;
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTimeWib(dateInput?: string | null): string {
  if (!dateInput) return "-";
  const d = new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return dateInput;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm} WIB`;
}

export function getInvoiceStatusForApi(status: InvoiceStatus): "lunas" | "belum_lunas" {
  return normalizeInvoiceStatus(status) === "PAID" ? "lunas" : "belum_lunas";
}

const timeWibFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

const isoDateWibFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Jakarta",
});

/** Format jam WIB yang deterministik antara SSR dan browser, mis. "13.45 WIB". */
export function formatTimeWib(dateInput?: string | null): string {
  if (!dateInput) return "-";
  const d = new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return "-";
  return `${timeWibFormatter.format(d)} WIB`;
}

/** Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (zona waktu WIB / Asia/Jakarta). */
export function getTodayWibIsoDate(): string {
  return isoDateWibFormatter.format(new Date());
}

/** Menghitung tanggal jatuh tempo default (+7 hari kalender) dari tanggal invoice YYYY-MM-DD. */
export function computeDefaultInvoiceDueDate(
  invoiceDate: string,
  days = DEFAULT_INVOICE_DUE_DAYS
): string {
  const base = Date.parse(invoiceDate.split("T")[0]);
  if (!Number.isFinite(base)) return invoiceDate;
  const due = new Date(base + days * 86400000);
  return due.toISOString().split("T")[0];
}

/**
 * Penanda visual "Lewat jatuh tempo": true bila invoice masih Belum lunas dan
 * tanggal jatuh tempo sudah lewat dari `referenceDateIso` (YYYY-MM-DD WIB).
 * Tidak mengubah status dokumen (tetap Belum lunas).
 */
export function isInvoiceOverdue(
  invoice: Pick<InvoiceRecord, "status" | "due_date">,
  referenceDateIso?: string
): boolean {
  if (normalizeInvoiceStatus(invoice.status) === "PAID") return false;
  if (!invoice.due_date || !referenceDateIso) return false;
  const dueIso = invoice.due_date.split("T")[0];
  const refIso = referenceDateIso.split("T")[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueIso) || !/^\d{4}-\d{2}-\d{2}$/.test(refIso)) {
    return false;
  }
  return dueIso < refIso;
}

/**
 * Menghasilkan kode lacak 8 digit yang valid. Jika API belum mengirim `tracking_code`,
 * fallback deterministik dibentuk dari nomor dokumen agar stabil di SSR dan klien.
 */
export function resolveTrackingCode(rawCode?: string | null, seed = ""): string {
  const digits = String(rawCode || "").replace(/\D/g, "");
  if (digits.length === 8) return digits;
  let hash = 2166136261;
  const source = seed.trim() || "INV-DEFAULT";
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (Math.abs(hash) % 90000000) + 10000000;
  return String(normalized);
}

/** Mengambil 2 huruf inisial nama pelanggan/perusahaan (mengabaikan prefiks PT/CV/UD). */
export function getEntityInitials(name?: string | null): string {
  const cleaned = String(name || "")
    .replace(/^(PT|CV|UD|PD)\s+/i, "")
    .trim();
  if (!cleaned) return "PL";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/** Menghitung label tempo deterministik dari tanggal invoice ke jatuh tempo (tanpa Date.now). */
export function formatDueTermLabel(invoiceDate?: string | null, dueDate?: string | null): string {
  if (!invoiceDate || !dueDate) return `Tempo ${DEFAULT_INVOICE_DUE_DAYS} hari`;
  const start = Date.parse(invoiceDate.split("T")[0]);
  const end = Date.parse(dueDate.split("T")[0]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return `Tempo ${DEFAULT_INVOICE_DUE_DAYS} hari`;
  }
  const diffDays = Math.round((end - start) / 86400000);
  if (diffDays <= 0) return "Jatuh tempo hari terbit";
  return `Tempo ${diffDays} hari`;
}

/**
 * Membentuk URL halaman Lacak Pesanan M5 dari env `NEXT_PUBLIC_M5_TRACK_URL` (atau argumen override).
 * Mengembalikan `null` bila base URL belum dikonfigurasi/disepakati tim M5.
 */
export function buildM5TrackUrl(
  trackingCode: string,
  baseUrlOverride?: string
): string | null {
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : process.env.NEXT_PUBLIC_M5_TRACK_URL || "";
  const cleanBase = rawBase.trim().replace(/\/+$/, "");
  if (!cleanBase) return null;
  const separator = cleanBase.includes("?") ? "&" : "?";
  return `${cleanBase}${separator}kode=${encodeURIComponent(trackingCode)}`;
}

/**
 * Menyusun isi pesan WhatsApp resmi invoice sesuai format System Analyst (UC-06):
 * memakai URL `M5_TRACK_URL` bila tersedia, atau teks petunjuk fallback bila belum disepakati M5.
 */
export function buildInvoiceWhatsAppMessage(
  invoice: Pick<
    InvoiceRecord,
    "invoice_number" | "customer_name" | "partner_name" | "total_amount" | "tracking_code"
  >,
  trackBaseUrl?: string
): string {
  const trackingCode = resolveTrackingCode(invoice.tracking_code, invoice.invoice_number);
  const formattedTotal = formatRupiah(invoice.total_amount);
  const trackUrl = buildM5TrackUrl(trackingCode, trackBaseUrl);

  const lines = [
    `Halo ${invoice.customer_name}, berikut invoice dari ${invoice.partner_name}:`,
    `No. Invoice : ${invoice.invoice_number}`,
    `Total       : ${formattedTotal}`,
    `Kode Lacak  : ${trackingCode}`,
    "",
  ];

  if (trackUrl) {
    lines.push("Bayar dan lacak pesanan Anda di:", trackUrl);
  } else {
    lines.push(FALLBACK_TRACK_INSTRUCTION);
  }

  return lines.join("\n");
}

/** Membentuk URL wa.me terformat (+62) untuk mengirim invoice ke WhatsApp customer. */
export function buildInvoiceWhatsAppUrl(
  invoice: Pick<
    InvoiceRecord,
    | "invoice_number"
    | "customer_name"
    | "partner_name"
    | "total_amount"
    | "tracking_code"
    | "customer_phone"
  >,
  trackBaseUrl?: string
): string {
  const message = buildInvoiceWhatsAppMessage(invoice, trackBaseUrl);
  const normalized = invoice.customer_phone
    ? normalizeInitialIndonesianPhone(invoice.customer_phone)
    : "";
  const digits = normalized.replace(/\D/g, "");
  const target = digits.startsWith("62") ? digits : "";
  return `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
}
