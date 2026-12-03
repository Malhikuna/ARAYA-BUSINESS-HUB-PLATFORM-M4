import { Quotation, QuotationStatus } from "@/types/quotation";
import { initialQuotations } from "./mock-quotations-data";
import {
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
  DEFAULT_PPN_RATE,
} from "@/lib/quotation-helpers";

const DEV_AUTH_HEADER = "Bearer mock-admin-token";

export const QUOTATION_STORAGE_KEY_DELETED = "araya_deleted_quotations_v5";
export const QUOTATION_STORAGE_KEY_ADDED = "araya_added_quotations_v5";
export const QUOTATION_STORAGE_KEY_UPDATED = "araya_updated_quotations_v5";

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
    const deletedIds: string[] = JSON.parse(sessionStorage.getItem(QUOTATION_STORAGE_KEY_DELETED) || "[]");
    const addedList: Quotation[] = JSON.parse(sessionStorage.getItem(QUOTATION_STORAGE_KEY_ADDED) || "[]");
    const updatedMap: Record<string, Partial<Quotation>> = JSON.parse(
      sessionStorage.getItem(QUOTATION_STORAGE_KEY_UPDATED) || "{}"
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
    const raw = sessionStorage.getItem(QUOTATION_STORAGE_KEY_ADDED);
    const list: Quotation[] = raw ? JSON.parse(raw) : [];
    const updated = [newQuo, ...list.filter((x) => x.id !== newQuo.id && x.quotation_number !== newQuo.quotation_number)];
    sessionStorage.setItem(QUOTATION_STORAGE_KEY_ADDED, JSON.stringify(updated));
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "created");
    sessionStorage.setItem(QUOTATION_TOAST_NUMBER_KEY, newQuo.quotation_number);
    window.dispatchEvent(new Event("araya-quotation-storage-update"));

    if (!skipApiSync) {
      fetch("/api/m4/v1/quotations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: DEV_AUTH_HEADER },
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
    const updatedRaw = sessionStorage.getItem(QUOTATION_STORAGE_KEY_UPDATED);
    const updatedMap: Record<string, Partial<Quotation>> = updatedRaw ? JSON.parse(updatedRaw) : {};
    updatedMap[id] = {
      ...(updatedMap[id] || {}),
      status: "terkirim" as QuotationStatus,
      sent_at: now,
      updated_at: now,
    };
    sessionStorage.setItem(QUOTATION_STORAGE_KEY_UPDATED, JSON.stringify(updatedMap));
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "sent");
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function approveQuotationInStorage(id: string, approvedAt?: string) {
  if (typeof window === "undefined") return;
  try {
    const now = approvedAt || new Date().toISOString();
    const updatedRaw = sessionStorage.getItem(QUOTATION_STORAGE_KEY_UPDATED);
    const updatedMap: Record<string, Partial<Quotation>> = updatedRaw ? JSON.parse(updatedRaw) : {};
    updatedMap[id] = {
      ...(updatedMap[id] || {}),
      status: "disetujui" as QuotationStatus,
      approved_at: now,
      updated_at: now,
    };
    sessionStorage.setItem(QUOTATION_STORAGE_KEY_UPDATED, JSON.stringify(updatedMap));
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "approved");
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function deleteQuotationFromStorage(id: string, quotationNumber?: string) {
  if (typeof window === "undefined") return;
  try {
    const deletedList: string[] = JSON.parse(sessionStorage.getItem(QUOTATION_STORAGE_KEY_DELETED) || "[]");
    for (const key of [id, quotationNumber].filter((k): k is string => Boolean(k))) {
      if (!deletedList.includes(key)) deletedList.push(key);
    }
    sessionStorage.setItem(QUOTATION_STORAGE_KEY_DELETED, JSON.stringify(deletedList));
    const rawAdded = sessionStorage.getItem(QUOTATION_STORAGE_KEY_ADDED);
    if (rawAdded) {
      const addedList: Quotation[] = JSON.parse(rawAdded);
      sessionStorage.setItem(
        QUOTATION_STORAGE_KEY_ADDED,
        JSON.stringify(addedList.filter((q) => q.id !== id && q.quotation_number !== id && q.quotation_number !== quotationNumber))
      );
    }
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "deleted");
    window.dispatchEvent(new Event("araya-quotation-storage-update"));
  } catch {
    // ignore
  }
}

export function saveUpdatedQuotationToStorage(updatedQuo: Quotation) {
  if (typeof window === "undefined") return;
  try {
    const updatedMap: Record<string, Partial<Quotation>> = JSON.parse(
      sessionStorage.getItem(QUOTATION_STORAGE_KEY_UPDATED) || "{}"
    );
    const entry = { ...updatedQuo, updated_at: new Date().toISOString() };
    updatedMap[updatedQuo.id] = entry;
    updatedMap[updatedQuo.quotation_number] = entry;
    sessionStorage.setItem(QUOTATION_STORAGE_KEY_UPDATED, JSON.stringify(updatedMap));
    sessionStorage.setItem(QUOTATION_TOAST_TYPE_KEY, "updated");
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
