export const QUOTATION_TOAST_TYPE_KEY = "araya_show_quotation_toast";
export const QUOTATION_TOAST_NUMBER_KEY = "araya_show_quotation_toast_number";
/** PRD v4.2: PPN dihapus dari UI & perhitungan M4 — selalu 0%. */
export const DEFAULT_PPN_RATE = 0;

/**
 * Hitung PPN per baris dengan pembulatan Round-Half-Up berbasis integer (BigInt),
 * bebas kesalahan floating-point sesuai aturan finansial Modul 4 (PRO-48 / TC-M4US2-06).
 */
export function calculateLineTaxRupiah(
  lineNetRupiah: number,
  taxRatePercent = DEFAULT_PPN_RATE
): number {
  if (!Number.isFinite(lineNetRupiah) || lineNetRupiah <= 0) return 0;
  if (!Number.isFinite(taxRatePercent) || taxRatePercent <= 0) return 0;
  const netInt = BigInt(Math.round(lineNetRupiah));
  const rateScaled = BigInt(Math.round(taxRatePercent * 100));
  const denominator = BigInt(10000);
  const rounded = (netInt * rateScaled + denominator / BigInt(2)) / denominator;
  return Number(rounded);
}

/**
 * Akumulasi subtotal, PPN per baris (Round-Half-Up), dan grand total penawaran.
 */
export function calculateQuotationTaxSummary(
  items: ReadonlyArray<{ subtotal: number }>,
  taxRatePercent = DEFAULT_PPN_RATE
): { subtotal: number; taxAmount: number; totalAmount: number } {
  let subtotal = 0;
  let taxAmount = 0;
  for (const item of items) {
    const lineNet = Number.isFinite(item.subtotal) && item.subtotal > 0 ? Math.round(item.subtotal) : 0;
    subtotal += lineNet;
    taxAmount += calculateLineTaxRupiah(lineNet, taxRatePercent);
  }
  return {
    subtotal,
    taxAmount,
    totalAmount: subtotal + taxAmount,
  };
}

export type CanonicalQuotationStatus = "DRAFT" | "SENT" | "APPROVED";

/**
 * Menormalkan status penawaran ke 3 status resmi v4.2: DRAFT (Draf), SENT (Terkirim), APPROVED (Disetujui).
 */
export function normalizeQuotationStatus(status?: string | null): CanonicalQuotationStatus {
  const lower = String(status || "").trim().toLowerCase();
  if (lower === "approved" || lower === "disetujui") return "APPROVED";
  if (lower === "draft" || lower === "draf") return "DRAFT";
  return "SENT";
}

export function getQuotationStatusLabel(
  status?: string | null
): "Draf" | "Terkirim" | "Disetujui" {
  const canonical = normalizeQuotationStatus(status);
  if (canonical === "APPROVED") return "Disetujui";
  if (canonical === "DRAFT") return "Draf";
  return "Terkirim";
}

/**
 * Menurunkan kode permintaan (PMT-XXXX) dari nomor penawaran.
 * Format backend PNW-YYYYMM-XXXX dicek lebih dulu sebelum format ringkas PNW-XXXX.
 */
export function derivePermintaanIdFromQuotationNumber(
  quotationNumber?: string | null
): string | undefined {
  if (!quotationNumber) return undefined;
  const match =
    quotationNumber.match(/PNW-\d{6}-(\d+)/i) ||
    quotationNumber.match(/PNW-(\d+)/i);
  return match ? `PMT-${match[1].padStart(4, "0")}` : undefined;
}

/**
 * Parsing string nominal harga menjadi bilangan bulat Rupiah (Round-Half-Up)
 * tanpa aritmetika floating-point.
 */
export function parsePriceRupiah(rawPrice?: string | number | null): number {
  if (rawPrice === null || rawPrice === undefined) return 0;
  const cleaned = String(rawPrice).trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return 0;
  const [intPart, decPart = ""] = cleaned.split(".");
  const base = Number.parseInt(intPart, 10);
  if (!Number.isSafeInteger(base)) return 0;
  return decPart.length > 0 && Number.parseInt(decPart[0], 10) >= 5 ? base + 1 : base;
}

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const WIB_ISO_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parseIsoDateToUtcMs(dateStr?: string): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return Date.UTC(y, m - 1, d);
  }
  const parsed = new Date(trimmed);
  return Number.isFinite(parsed.getTime()) ? parsed.getTime() : null;
}

export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return "-";
  try {
    const trimmed = dateStr.trim();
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
    if (!Number.isFinite(d.getTime())) return dateStr;
    const { day, monthIdx, year } = extractWibParts(d);
    return `${day} ${MONTHS_ID[monthIdx] || ""} ${year}`.trim();
  } catch {
    return dateStr;
  }
}

/** Mengembalikan tanggal hari ini berformat YYYY-MM-DD dalam zona waktu WIB (Asia/Jakarta). */
export function getTodayDateStr(): string {
  return WIB_ISO_DATE_FORMATTER.format(new Date());
}

export function calculateValidUntil(dateStr: string, days = 14): string {
  if (!dateStr || !Number.isFinite(days)) return "";
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "";
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";
  const target = new Date(Date.UTC(y, m - 1, d + days));
  if (!Number.isFinite(target.getTime())) return "";
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(target.getUTCDate()).padStart(2, "0")}`;
}

const WIB_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function extractWibParts(d: Date): {
  day: number;
  monthIdx: number;
  year: string;
  hours: string;
  minutes: string;
} {
  const parts = WIB_TIME_FORMATTER.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || "";
  const rawHour = get("hour");
  return {
    day: Number(get("day")),
    monthIdx: Number(get("month")) - 1,
    year: get("year"),
    hours: rawHour === "24" ? "00" : rawHour,
    minutes: get("minute"),
  };
}

/**
 * Format timestamp database (created_at / updated_at) ke teks waktu Indonesia (Asia/Jakarta WIB).
 */
export function formatWaktuPembaruan(dateInput?: string | Date): string {
  if (!dateInput) return "-";
  try {
    const d = new Date(dateInput);
    if (!Number.isFinite(d.getTime())) return String(dateInput);
    const { day, monthIdx, year, hours, minutes } = extractWibParts(d);
    return `${day} ${MONTHS_ID[monthIdx] || ""} ${year}, ${hours}.${minutes} WIB`.trim();
  } catch {
    return "-";
  }
}

/**
 * Format jam singkat HH:mm (Asia/Jakarta WIB) dari timestamp valid; mengembalikan string kosong bila tidak valid.
 */
export function formatJamSingkat(dateInput?: string | Date): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (!Number.isFinite(d.getTime())) return "";
  const { hours, minutes } = extractWibParts(d);
  return `${hours}.${minutes}`;
}

/**
 * Menghitung masa berlaku dan sisa hari aktif dari tanggal penawaran dan valid_until.
 * Bila valid_until kosong (opsional di v4.2), mengembalikan "-" tanpa mengarang +14 hari.
 */
export function hitungMasaBerlaku(quotationDateStr: string, validUntilStr?: string): {
  durasiHari: number;
  labelMasaBerlaku: string;
  sisaHariLabel: string;
} {
  if (!validUntilStr || !validUntilStr.trim()) {
    return { durasiHari: 0, labelMasaBerlaku: "-", sisaHariLabel: "-" };
  }
  const qMs = parseIsoDateToUtcMs(quotationDateStr);
  const vMs = parseIsoDateToUtcMs(validUntilStr);
  if (qMs === null || vMs === null) {
    return { durasiHari: 0, labelMasaBerlaku: "-", sisaHariLabel: "-" };
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const durasiHari = Math.max(1, Math.round((vMs - qMs) / dayMs));
  const validUntilIso = new Date(vMs).toISOString().split("T")[0];
  const validUntilFormatted = formatTanggalIndo(validUntilIso);
  const labelMasaBerlaku = `${durasiHari} hari (hingga ${validUntilFormatted})`;

  const todayMs =
    typeof window === "undefined" ? vMs : (parseIsoDateToUtcMs(getTodayDateStr()) ?? vMs);
  const sisaHari = Math.round((vMs - todayMs) / dayMs);

  const sisaHariLabel =
    sisaHari > 0
      ? `${sisaHari} hari`
      : sisaHari === 0
      ? "Hari terakhir"
      : "Lewat batas berlaku";

  return { durasiHari, labelMasaBerlaku, sisaHariLabel };
}
