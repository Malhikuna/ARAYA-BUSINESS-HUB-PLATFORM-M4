// Zona waktu dikunci agar render server (UTC) dan browser menghasilkan teks yang sama.
const TIME_ZONE = "Asia/Jakarta";

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

const ribuanFormatter = new Intl.NumberFormat("id-ID");

const tanggalFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeZone: TIME_ZONE,
});

const MONTHS_SHORT_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const wibDateTimePartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Format nilai uang ke Rupiah, mis. "194250.00" -> "Rp 194.250".
 * Menerima number, bigint, atau string desimal dari API (mis. "194250.00").
 */
export function formatRupiah(value: number | bigint | string): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "Rp 0";
    try {
      return (rupiahFormatter.format as (val: unknown) => string)(trimmed);
    } catch {
      const num = Number(trimmed);
      return Number.isNaN(num) ? "Rp 0" : rupiahFormatter.format(num);
    }
  }
  return rupiahFormatter.format(value);
}

/**
 * Format string digit bulat menjadi ribuan bertitik tanpa float, mis. "70000" -> "70.000".
 */
export function formatRibuan(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  if (!clean) return "";
  return ribuanFormatter.format(BigInt(clean));
}

/** Format tanggal, mis. "2026-10-21" -> "21 Oktober 2026". */
export function formatTanggal(value: Date | string | number): string {
  return tanggalFormatter.format(new Date(value));
}

/** Format tanggal + jam WIB sesuai PRD 7.1, mis. "7 Nov 2026, 17.01 WIB". */
export function formatTanggalWaktu(value: Date | string | number): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "-";
  const parts = wibDateTimePartsFormatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value || "";
  const day = Number(get("day"));
  const monthIdx = Number(get("month")) - 1;
  const year = get("year");
  const rawHour = get("hour");
  const hour = rawHour === "24" ? "00" : rawHour;
  const minute = get("minute");
  return `${day} ${MONTHS_SHORT_ID[monthIdx] || ""} ${year}, ${hour}.${minute} WIB`.trim();
}
