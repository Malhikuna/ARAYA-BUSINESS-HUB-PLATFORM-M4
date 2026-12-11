import { Customer } from "@/types/customer";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
  partnerService,
} from "@/lib/services/partner-directory";

export interface DbCustomerRow {
  id: string;
  partner_id?: string | null;
  name: string;
  email?: string | null;
  phone: string;
  address?: string | null;
  source?: Customer["source"];
  created_at?: string;
}

export const initialCustomers: Customer[] = [
  { id: "CUST-001", partnerId: SEEDED_PARTNER_PRODUK_ID, name: "PT Maju Bersama", initials: "MB", avatarBg: "bg-blue-100 text-blue-700", phone: "+6281234567890", email: "kontak@majubersama.co.id", address: "Jl. Asia Afrika No. 45, Bandung", city: "Bandung", source: "Checkout katalog", partnerRole: "PARTNER_PRODUCT", createdAt: "2026-11-10T09:00:00.000Z" },
  { id: "CUST-002", partnerId: SEEDED_PARTNER_JASA_ID, name: "CV Karya Mandiri", initials: "KM", avatarBg: "bg-cyan-100 text-cyan-700", phone: "+6281322110045", email: "halo@karyamandiri.com", address: "Jl. Pemuda No. 12, Surabaya", city: "Surabaya", source: "Permintaan jasa", partnerRole: "PARTNER_SERVICE", createdAt: "2026-11-09T09:00:00.000Z" },
  { id: "CUST-003", partnerId: SEEDED_PARTNER_PRODUK_ID, name: "Budi Santoso", initials: "BS", avatarBg: "bg-amber-100 text-amber-700", phone: "+6285760012233", email: "budi.santoso@gmail.com", address: "Jl. Sudirman No. 88, Jakarta Selatan", city: "Jakarta", source: "Checkout katalog", partnerRole: "PARTNER_PRODUCT", createdAt: "2026-11-08T09:00:00.000Z" },
  { id: "CUST-004", partnerId: SEEDED_PARTNER_PRODUK_ID, name: "PT Mega Logistik Nusantara", initials: "ML", avatarBg: "bg-indigo-100 text-indigo-700", phone: "+6281198765432", email: "admin@megalogistik.co.id", address: "Jl. Gajah Mada No. 102, Semarang", city: "Semarang", source: "Input partner", partnerRole: "PARTNER_PRODUCT", createdAt: "2026-11-07T09:00:00.000Z" },
  { id: "CUST-005", partnerId: SEEDED_PARTNER_PRODUK_ID, name: "CV Sukses Berkah", initials: "SB", avatarBg: "bg-blue-100 text-blue-700", phone: "+6282144556677", email: "info@suksesberkah.id", address: "Jl. Malioboro No. 15, Yogyakarta", city: "Yogyakarta", source: "Input partner", partnerRole: "PARTNER_PRODUCT", createdAt: "2026-11-06T09:00:00.000Z" },
];

export function getCustomerInitials(name: string, singleWordLength = 2): string {
  const trimmed = name.trim();
  if (!trimmed) return "P";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, singleWordLength).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

const KNOWN_CITIES = [
  "Jakarta Selatan", "Jakarta Pusat", "Jakarta Barat", "Jakarta Timur", "Jakarta Utara",
  "Tangerang Selatan", "Bandar Lampung", "Pangkal Pinang", "Tanjung Pinang", "Palangka Raya",
  "Banda Aceh", "Jakarta", "Bandung", "Surabaya", "Semarang", "Yogyakarta", "Medan", "Padang",
  "Palembang", "Jambi", "Bengkulu", "Pekanbaru", "Batam", "Makassar", "Denpasar", "Malang",
  "Solo", "Surakarta", "Bogor", "Depok", "Tangerang", "Bekasi", "Samarinda", "Balikpapan",
  "Banjarmasin", "Banjarbaru", "Pontianak", "Manado", "Gorontalo", "Palu", "Kendari", "Mamuju",
  "Ambon", "Ternate", "Jayapura", "Sorong", "Manokwari", "Merauke", "Kupang", "Mataram",
  "Cimahi", "Cirebon", "Sukabumi", "Tasikmalaya", "Magelang", "Pekalongan", "Tegal", "Salatiga",
  "Kediri", "Blitar", "Madiun", "Probolinggo", "Pasuruan", "Mojokerto", "Batu", "Sleman", "Bantul",
];

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700", "bg-cyan-100 text-cyan-700", "bg-amber-100 text-amber-700", "bg-purple-100 text-purple-700",
  "bg-indigo-100 text-indigo-700", "bg-emerald-100 text-emerald-700", "bg-rose-100 text-rose-700", "bg-teal-100 text-teal-700",
];

function toTitleCase(str: string): string {
  return str.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

export function detectCityFromAddress(address: string, fallback = "Bandung"): string {
  if (!address || typeof address !== "string") return fallback;
  const cleanAddr = address.trim();
  if (!cleanAddr) return fallback;

  const kotaMatch = cleanAddr.match(/(?:kota|kabupaten|kab\.)\s+([a-zA-Z\s]+?)(?:,|$|\d)/i);
  if (kotaMatch?.[1]) {
    const raw = kotaMatch[1].trim();
    if (raw.length >= 3 && raw.length <= 25) return toTitleCase(raw);
  }

  const lower = cleanAddr.toLowerCase();
  const found = KNOWN_CITIES.find((c) => {
    const pattern = new RegExp(`(^|[^a-zA-Z])${c.toLowerCase()}([^a-zA-Z]|$)`, "i");
    return pattern.test(lower);
  });
  if (found) return found;

  const parts = cleanAddr.split(/[,–-]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    for (let i = parts.length - 1; i >= 1; i--) {
      const candidate = parts[i].replace(/^(kota|kabupaten|kab\.)\s+/i, "").replace(/\b\d{4,}\b/g, "").trim();
      if (candidate && candidate.length >= 3 && candidate.length <= 25 && !/\b(jl|jalan|gang|gg|komp|komplek|blok|rt|rw|no|nomor)\b/i.test(candidate) && !/\d/.test(candidate)) {
        return toTitleCase(candidate);
      }
    }
  }

  if (parts.length === 1 && cleanAddr.length <= 30 && !/\b(jl|jalan|gang|gg|komp|komplek|blok|rt|rw|no|nomor)\b/i.test(cleanAddr) && !/\d/.test(cleanAddr)) {
    const candidate = cleanAddr.replace(/^(kota|kabupaten|kab\.)\s+/i, "").trim();
    if (candidate.length >= 3) return toTitleCase(candidate);
  }

  return fallback;
}

export function getCustomerAvatarBg(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("62") ? "0" + digits.slice(2) : digits;
}

/**
 * Menghapus spasi dari nomor WhatsApp sebelum dikirim ke API agar lolos validasi backend.
 */
export function sanitizePhoneForApi(phone: string): string {
  return phone.trim().replace(/\s+/g, "");
}

export function mapDatabaseRowToCustomer(row: DbCustomerRow, newKeys: string[]): Customer {
  const normalizedEmail = (row.email || "").trim().toLowerCase();
  const partnerRec = partnerService.findVerifiedById(row.partner_id);
  const isRecentlyAdded =
    newKeys.includes(row.id) ||
    (Boolean(normalizedEmail) && newKeys.includes(normalizedEmail)) ||
    newKeys.includes(row.name.toLowerCase());
  return {
    id: row.id,
    partnerId: row.partner_id || undefined,
    partnerRole: partnerRec?.partnerRole,
    name: row.name,
    initials: getCustomerInitials(row.name),
    avatarBg: getCustomerAvatarBg(row.name),
    phone: row.phone,
    email: normalizedEmail,
    address: row.address || "",
    city: detectCityFromAddress(row.address || "", ""),
    source: row.source ?? (isRecentlyAdded ? "Input partner" : undefined),
    isNew: isRecentlyAdded,
    createdAt: row.created_at || new Date().toISOString(),
  };
}
