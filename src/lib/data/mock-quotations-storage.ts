import { Quotation, QuotationStatus } from "@/types/quotation";
import { initialQuotations } from "./mock-quotations-data";
import {
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
  DEFAULT_PPN_RATE,
} from "@/lib/quotation-helpers";

import { resolveQuotationAuthHeader } from "@/lib/quotation-workflow-helpers";
import { getAuthSessionToken } from "@/lib/auth/auth-session";

export const QUOTATION_STORAGE_KEY_DELETED = "araya_deleted_quotations_v5";
export const QUOTATION_STORAGE_KEY_ADDED = "araya_added_quotations_v5";
export const QUOTATION_STORAGE_KEY_UPDATED = "araya_updated_quotations_v5";
const QUOTATION_STORAGE_KEY_DB_CACHE = "araya_db_quotations_cache_v1";

function scopedKey(base: string): string {
  if (typeof window === "undefined") return base;
  try {
    const role = localStorage.getItem("araya_dev_active_role") || "default";
    const tokenTail = (getAuthSessionToken() || "").slice(-12);
    return `${base}:${role}${tokenTail ? `:${tokenTail}` : ""}`;
  } catch {
    return base;
  }
}

export function subscribeQuotationStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("araya-quotation-storage-update", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("araya-quotation-storage-update", callback);
  };
}

export function applyQuotationStorageOverlay(baseList: Quotation[]): Quotation[] {
  if (typeof window === "undefined") return baseList;
  try {
    const deletedIds: string[] = JSON.parse(sessionStorage.getItem(scopedKey(QUOTATION_STORAGE_KEY_DELETED)) || "[]");
    const addedList: Quotation[] = JSON.parse(sessionStorage.getItem(scopedKey(QUOTATION_STORAGE_KEY_ADDED)) || "[]");
    const updatedMap: Record<string, Partial<Quotation>> = JSON.parse(
      sessionStorage.getItem(scopedKey(QUOTATION_STORAGE_KEY_UPDATED)) || "{}"
    );
    const merged = [
      ...addedList,
      ...baseList.filter((q) => !addedList.some((a) => a.id === q.id || a.quotation_number === q.quotation_number)),
    ];
    return merged
      .filter((q) => !deletedIds.includes(q.id) && !deletedIds.includes(q.quotation_number))
      .map((q) => {
        const patch = updatedMap[q.id] || updatedMap[q.quotation_number];
        return patch ? { ...q, ...patch } : q;
      });
  } catch {
    return baseList;
  }
}

export function getCachedDbQuotations(): Quotation[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(scopedKey(QUOTATION_STORAGE_KEY_DB_CACHE));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Quotation[]) : null;
  } catch {
    return null;
  }
}

export function saveDbQuotationsCache(list: Quotation[]): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(scopedKey(QUOTATION_STORAGE_KEY_DB_CACHE), JSON.stringify(list));
  } catch {
    // ignore storage error
  }
}

export function getStoredQuotations(): Quotation[] {
  return applyQuotationStorageOverlay(initialQuotations);
}

export function getServerStoredQuotations(): Quotation[] {
  return initialQuotations;
}

export function findQuotationById(id: string): Quotation | null {
  const all = getStoredQuotations();
  return all.find((q) => q.id === id || q.quotation_number === id) || null;
}

export function saveNewQuotationToStorage(newQuo: Quotation, skipApiSync = false) {
  if (typeof window === "undefined") return;
  try {
    const addedKey = scopedKey(QUOTATION_STORAGE_KEY_ADDED);
    const raw = sessionStorage.getItem(addedKey);
    const list: Quotation[] = raw ? JSON.parse(raw) : [];
    const updated = [newQuo, ...list.filter((x) => x.id !== newQuo.id && x.quotation_number !== newQuo.quotation_number)];
    sessionStorage.setItem(addedKey, JSON.stringify(updated));
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "created");
    sessionStorage.setItem(QUOTATION_TOAST_NUMBER_KEY, newQuo.quotation_number);
    window.dispatchEvent(new Event("araya-quotation-storage-update"));

    if (!skipApiSync) {
      const authHeader = resolveQuotationAuthHeader();
      fetch("/api/m4/v1/quotations", {
        method: "POST",
        headers: authHeader
          ? { "Content-Type": "application/json", Authorization: authHeader }
          : { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: newQuo.customer_id,
          quotation_date: newQuo.quotation_date,
          valid_until: newQuo.valid_until,
          notes: newQuo.notes,
          items: newQuo.items.map((it) => ({
            product_service_id: it.product_service_id,
            description: it.name,
            quantity: it.quantity,
            unit_price: it.unit_price,
            discount_amount: 0,
            tax_rate: newQuo.tax_rate ?? (newQuo.tax_amount > 0 ? DEFAULT_PPN_RATE : 0),
          })),
        }),
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

export function markQuotationAsSentInStorage(id: string, sentAt?: string) {
  if (typeof window === "undefined") return;
  try {
    const now = sentAt || new Date().toISOString();
    const updatedKey = scopedKey(QUOTATION_STORAGE_KEY_UPDATED);
    const updatedRaw = sessionStorage.getItem(updatedKey);
    const updatedMap: Record<string, Partial<Quotation>> = updatedRaw ? JSON.parse(updatedRaw) : {};
    updatedMap[id] = {
      ...(updatedMap[id] || {}),
      status: "terkirim" as QuotationStatus,
      sent_at: now,
      updated_at: now,
    };
    sessionStorage.setItem(updatedKey, JSON.stringify(updatedMap));
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function approveQuotationInStorage(id: string, approvedAt?: string) {
  if (typeof window === "undefined") return;
  try {
    const now = approvedAt || new Date().toISOString();
    const updatedKey = scopedKey(QUOTATION_STORAGE_KEY_UPDATED);
    const updatedRaw = sessionStorage.getItem(updatedKey);
    const updatedMap: Record<string, Partial<Quotation>> = updatedRaw ? JSON.parse(updatedRaw) : {};
    updatedMap[id] = {
      ...(updatedMap[id] || {}),
      status: "disetujui" as QuotationStatus,
      approved_at: now,
      updated_at: now,
    };
    sessionStorage.setItem(updatedKey, JSON.stringify(updatedMap));
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function saveUpdatedQuotationToStorage(updatedQuo: Quotation) {
  if (typeof window === "undefined") return;
  try {
    const updatedKey = scopedKey(QUOTATION_STORAGE_KEY_UPDATED);
    const updatedMap: Record<string, Partial<Quotation>> = JSON.parse(
      sessionStorage.getItem(updatedKey) || "{}"
    );
    const entry = { ...updatedQuo, updated_at: new Date().toISOString() };
    updatedMap[updatedQuo.id] = entry;
    updatedMap[updatedQuo.quotation_number] = entry;
    sessionStorage.setItem(updatedKey, JSON.stringify(updatedMap));
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function generateNextQuotationNumber(): string {
  if (typeof window === "undefined") return "PNW-0006";
  const all = getStoredQuotations();
  const maxNum = all.reduce((max, q) => {
    const match = q.quotation_number.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      return n > max ? n : max;
    }
    return max;
  }, 5);
  return `PNW-${String(maxNum + 1).padStart(4, "0")}`;
}

/**
 * Menghasilkan nomor penawaran PNW-XXXX dari ID permintaan.
 * Bila ID berasal dari backend (UUID / bukan format PMT-XXXX), fallback aman ke generator PNW-.
 */
export function generateQuotationNumberForPermintaan(permintaanId?: string | null): string {
  if (permintaanId && /^PMT-\d+$/i.test(permintaanId.trim())) {
    return permintaanId.trim().replace(/^PMT-/i, "PNW-");
  }
  return generateNextQuotationNumber();
}
