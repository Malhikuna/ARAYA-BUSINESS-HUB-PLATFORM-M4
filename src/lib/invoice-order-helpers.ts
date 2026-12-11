import {
  CanonicalInvoiceStatus,
  InvoiceRecord,
  OrderProcessGuardResult,
  OrderRecord,
  OrderStatus,
} from "@/types/invoice-order";
import { formatRupiah, formatTanggalWaktu } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Default jatuh tempo invoice sesuai ketetapan PRD v4.2: 7 hari kalender sejak terbit. */
export const DEFAULT_INVOICE_DUE_DAYS = 7;

export const FALLBACK_TRACK_INSTRUCTION =
  "Buka menu Lacak pesanan di Araya Business Hub dan masukkan kode lacak di atas.";

const INTERNAL_SPEC_TAG_REGEX =
  /\s*\((?:Aturan\s+U-\d+|BR-\d+|UC-\d+|FR-\d+|NFR-\d+|M4-US\d*)\)/gi;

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
 * Membersihkan akhiran kode spesifikasi internal (mis. "(BR-09)", "(Aturan U-01)")
 * agar pesan error yang tampil di UI ramah bagi pengguna akhir.
 */
export function sanitizeInvoiceOrderErrorMessage(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(INTERNAL_SPEC_TAG_REGEX, "").replace(/\s{2,}/g, " ").trim();
  return cleaned || fallback;
}

/**
 * Guard progres Order Partner (UC-08):
 * Semua order baru terbentuk setelah invoice Lunas, sehingga transisi berjalan satu arah:
 * Baru -> Diproses -> Selesai (final dan terkunci).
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
      reason: "Order sudah selesai dan tidak dapat diubah.",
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

const dateWibPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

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

/** Format tanggal Indonesia deterministik di zona waktu WIB, mis. "20 Nov 2026". */
export function formatDateId(dateInput?: string | null): string {
  if (!dateInput) return "-";
  const trimmed = dateInput.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const year = dateOnly[1];
    const monthIdx = Number(dateOnly[2]) - 1;
    const day = Number(dateOnly[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${MONTHS_ID[monthIdx]} ${year}`;
    }
  }
  const d = new Date(trimmed);
  if (!Number.isFinite(d.getTime())) return dateInput;
  const parts = dateWibPartsFormatter.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || "";
  const day = Number(get("day"));
  const monthIdx = Number(get("month")) - 1;
  const year = get("year");
  return `${day} ${MONTHS_ID[monthIdx] || ""} ${year}`.trim();
}

/** Format tanggal + jam WIB sesuai PRD Bab 7.1, mis. "7 Nov 2026, 17.01 WIB". */
export function formatDateTimeWib(dateInput?: string | null): string {
  if (!dateInput) return "-";
  const formatted = formatTanggalWaktu(dateInput);
  return formatted === "-" ? dateInput : formatted;
}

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
 * Mengembalikan kode lacak 8 digit yang valid dari server.
 * Jika kosong/tidak valid, mengembalikan string kosong (tidak pernah mengarang hash palsu).
 */
export function resolveTrackingCode(rawCode?: string | null): string {
  const digits = String(rawCode || "").replace(/\D/g, "");
  return digits.length === 8 ? digits : "";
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
 * Membentuk URL halaman Lacak Pesanan dari env `NEXT_PUBLIC_M5_TRACK_URL` (atau override).
 * Mengembalikan `null` bila base URL atau kode lacak belum tersedia.
 */
export function buildM5TrackUrl(
  trackingCode: string,
  baseUrlOverride?: string
): string | null {
  const cleanCode = resolveTrackingCode(trackingCode);
  if (!cleanCode) return null;
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : process.env.NEXT_PUBLIC_M5_TRACK_URL || "";
  const cleanBase = rawBase.trim().replace(/\/+$/, "");
  if (!cleanBase) return null;
  const separator = cleanBase.includes("?") ? "&" : "?";
  return `${cleanBase}${separator}kode=${encodeURIComponent(cleanCode)}`;
}

/** Mengecek apakah nomor WhatsApp pelanggan valid untuk tujuan tautan wa.me (+62...). */
export function hasValidWhatsAppPhone(phone?: string | null): boolean {
  if (!phone) return false;
  const normalized = normalizeInitialIndonesianPhone(phone);
  const digits = normalized.replace(/\D/g, "");
  return digits.startsWith("628") && digits.length >= 10 && digits.length <= 14;
}

/**
 * Menyusun isi pesan WhatsApp resmi invoice sesuai format PRD UC-06:
 * memakai URL lacak bila tersedia, atau teks petunjuk fallback.
 */
export function buildInvoiceWhatsAppMessage(
  invoice: Pick<
    InvoiceRecord,
    "invoice_number" | "customer_name" | "partner_name" | "total_amount" | "tracking_code"
  > & { total_decimal?: string },
  trackBaseUrl?: string
): string {
  const trackingCode = resolveTrackingCode(invoice.tracking_code);
  const formattedTotal = formatRupiah(invoice.total_decimal ?? invoice.total_amount);
  const trackUrl = buildM5TrackUrl(trackingCode, trackBaseUrl);

  const lines = [
    `Halo ${invoice.customer_name}, berikut invoice dari ${invoice.partner_name}:`,
    `No. Invoice : ${invoice.invoice_number}`,
    `Total       : ${formattedTotal}`,
    `Kode Lacak  : ${trackingCode || "-"}`,
    "",
  ];

  if (trackUrl) {
    lines.push("Bayar dan lacak pesanan Anda di:", trackUrl);
  } else {
    lines.push(FALLBACK_TRACK_INSTRUCTION);
  }

  return lines.join("\n");
}

/** Membentuk URL wa.me terformat (+62) untuk mengirim invoice ke WhatsApp pelanggan. */
export function buildInvoiceWhatsAppUrl(
  invoice: Pick<
    InvoiceRecord,
    | "invoice_number"
    | "customer_name"
    | "partner_name"
    | "total_amount"
    | "tracking_code"
    | "customer_phone"
  > & { total_decimal?: string },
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
