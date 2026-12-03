import { Quotation, QuotationStatus, DbQuotationRow, DbQuotationItemRow } from "@/types/quotation";
import { initialQuotations } from "./mock-quotations-data";
import { initialPermintaan } from "./mock-permintaan-data";
import {
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
  DEFAULT_PPN_RATE,
  calculateLineTaxRupiah,
  calculateQuotationTaxSummary,
  derivePermintaanIdFromQuotationNumber,
  normalizeQuotationStatus,
  getQuotationStatusLabel,
  parsePriceRupiah,
  formatTanggalIndo,
  getTodayDateStr,
  calculateValidUntil,
  formatWaktuPembaruan,
  formatJamSingkat,
  hitungMasaBerlaku,
} from "@/lib/quotation-helpers";
import {
  QUOTATION_STORAGE_KEY_DELETED,
  QUOTATION_STORAGE_KEY_ADDED,
  QUOTATION_STORAGE_KEY_UPDATED,
  subscribeQuotationStorage,
  applyQuotationStorageOverlay,
  getStoredQuotations,
  getServerStoredQuotations,
  findQuotationById,
  saveNewQuotationToStorage,
  markQuotationAsSentInStorage,
  approveQuotationInStorage,
  deleteQuotationFromStorage,
  saveUpdatedQuotationToStorage,
  generateNextQuotationNumber,
  generateQuotationNumberForPermintaan,
} from "./mock-quotations-storage";

export {
  initialQuotations,
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
  DEFAULT_PPN_RATE,
  calculateLineTaxRupiah,
  calculateQuotationTaxSummary,
  derivePermintaanIdFromQuotationNumber,
  normalizeQuotationStatus,
  getQuotationStatusLabel,
  parsePriceRupiah,
  formatTanggalIndo,
  getTodayDateStr,
  calculateValidUntil,
  formatWaktuPembaruan,
  formatJamSingkat,
  hitungMasaBerlaku,
  QUOTATION_STORAGE_KEY_DELETED,
  QUOTATION_STORAGE_KEY_ADDED,
  QUOTATION_STORAGE_KEY_UPDATED,
  subscribeQuotationStorage,
  applyQuotationStorageOverlay,
  getStoredQuotations,
  getServerStoredQuotations,
  findQuotationById,
  saveNewQuotationToStorage,
  markQuotationAsSentInStorage,
  approveQuotationInStorage,
  deleteQuotationFromStorage,
  saveUpdatedQuotationToStorage,
  generateNextQuotationNumber,
  generateQuotationNumberForPermintaan,
};

const DEV_AUTH_HEADER = "Bearer mock-admin-token";

/**
 * Menghasilkan riwayat aktivitas dinamis berdasarkan status, timestamp, dan detail email pelanggan.
 */
export function getQuotationActivities(quotation: Quotation) {
  if (quotation.activities && quotation.activities.length > 0) {
    return quotation.activities;
  }

  const list = [];
  const fallbackDate = quotation.quotation_date || "";
  const updatedDate = quotation.updated_at ? new Date(quotation.updated_at) : new Date(fallbackDate);
  const createdDate =
    quotation.created_at || quotation.createdAt
      ? new Date(quotation.created_at || quotation.createdAt!)
      : new Date(fallbackDate);

  const updatedTime = formatJamSingkat(updatedDate) || "-";
  const sentTime = formatJamSingkat(quotation.sent_at ? new Date(quotation.sent_at) : updatedDate) || updatedTime;
  const approvedTime = formatJamSingkat(quotation.approved_at ? new Date(quotation.approved_at) : updatedDate) || updatedTime;
  const createdTime = formatJamSingkat(createdDate) || "-";
  const canonical = normalizeQuotationStatus(quotation.status);

  if (canonical === "APPROVED") {
    list.push({
      id: "ACT-APPROVE",
      title: "Penawaran disetujui",
      time: approvedTime,
      description: "",
      status: "completed" as const,
    });
  }

  if (canonical !== "DRAFT") {
    list.push({
      id: "ACT-SEND",
      title: "Terkirim ke pelanggan",
      time: sentTime,
      description: quotation.customer_email
        ? `Penawaran dikirim ke ${quotation.customer_email}`
        : `Dokumen penawaran dikirim ke ${quotation.customer_name}`,
      status: "completed" as const,
    });
  }

  list.push({
    id: "ACT-CREATE",
    title: "Dokumen dibuat",
    time: createdTime,
    description: `Dibuat untuk ${quotation.customer_name} (${quotation.quotation_number}) melalui generator draf penjualan`,
    status: "completed" as const,
  });

  return list;
}

export function mapDatabaseRowToQuotation(row: DbQuotationRow): Quotation {
  const linkedRequestId = row.service_request_id || row.service_requests?.id || undefined;
  const derivedPmtId = derivePermintaanIdFromQuotationNumber(row.quotation_number);
  const matchedPmt = derivedPmtId ? initialPermintaan.find((p) => p.id === derivedPmtId) : undefined;

  return {
    id: row.id,
    quotation_number: row.quotation_number,
    customer_id: row.customer_id,
    customer_name: row.customers?.name || "Pelanggan",
    customer_phone: row.customers?.phone,
    customer_email: row.customers?.email,
    customer_address: row.customers?.address,
    partner_name: row.partner?.name || row.partner_name || undefined,
    partner_phone: row.partner?.whatsapp || row.partner?.phone || row.partner_phone || undefined,
    quotation_date: row.quotation_date ? String(row.quotation_date).split("T")[0] : "",
    valid_until: row.valid_until ? String(row.valid_until).split("T")[0] : undefined,
    status: row.status as QuotationStatus,
    subtotal: Number(row.subtotal) || 0,
    discount_amount: Number(row.discount_amount) || 0,
    tax_amount: Number(row.tax_amount) || 0,
    total_amount: Number(row.total_amount) || 0,
    notes: row.notes || "",
    service_request_id: linkedRequestId,
    permintaan_id: linkedRequestId || derivedPmtId,
    permintaan_title: row.service_requests?.title || matchedPmt?.title || row.notes || "Layanan konsultasi & jasa",
    sent_at: row.sent_at || undefined,
    approved_at: row.approved_at || undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: Array.isArray(row.quotation_items)
      ? row.quotation_items.map((it: DbQuotationItemRow) => ({
          id: it.id,
          product_service_id: it.product_service_id,
          name: it.description?.split(" — ")[0] || it.products_services?.name || "Item",
          description: it.description?.includes(" — ") ? it.description.split(" — ").slice(1).join(" — ") : undefined,
          quantity: Number(it.quantity) || 1,
          unit_price: Number(it.unit_price) || 0,
          subtotal: Number(it.subtotal) || 0,
          unit: it.products_services?.unit || "Paket",
          category: it.products_services?.type === "SERVICE" ? "Jasa" : "Produk",
        }))
      : [],
  };
}

export async function fetchQuotationDetailFromDatabase(id: string): Promise<Quotation | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch(`/api/m4/v1/quotations/${id}`, { headers: { Authorization: DEV_AUTH_HEADER } });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.success || !json.data) return null;
    return applyQuotationStorageOverlay([mapDatabaseRowToQuotation(json.data)])[0] || null;
  } catch {
    return null;
  }
}

export async function fetchQuotationsListFromDatabase(): Promise<Quotation[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/api/m4/v1/quotations?limit=100", { headers: { Authorization: DEV_AUTH_HEADER } });
    if (!res.ok) return [];
    const json = await res.json();
    return json.success && Array.isArray(json.data)
      ? applyQuotationStorageOverlay(json.data.map(mapDatabaseRowToQuotation))
      : [];
  } catch {
    return [];
  }
}
