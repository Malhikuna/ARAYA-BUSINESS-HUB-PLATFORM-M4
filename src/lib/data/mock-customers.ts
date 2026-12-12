import { Customer } from "@/types/customer";
import { buildClientAuthHeaders } from "@/lib/auth/client-auth-header";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";
import {
  initialCustomers,
  getCustomerInitials,
  detectCityFromAddress,
  getCustomerAvatarBg,
  normalizePhoneDigits,
  sanitizePhoneForApi,
} from "@/lib/data/mock-customers-data";
import {
  CUSTOMERS_DB_SYNCED_KEY,
  getCustomersDbSynced,
  getServerCustomersDbSynced,
  syncCustomersFromDatabase,
  fetchCustomerByIdFromDatabase,
  deleteCustomerFromStorage,
  type CustomerMutationResult,
} from "@/lib/data/mock-customers-api";

export {
  initialCustomers,
  getCustomerInitials,
  detectCityFromAddress,
  getCustomerAvatarBg,
  normalizePhoneDigits,
  sanitizePhoneForApi,
  CUSTOMERS_DB_SYNCED_KEY,
  getCustomersDbSynced,
  getServerCustomersDbSynced,
  syncCustomersFromDatabase,
  fetchCustomerByIdFromDatabase,
  deleteCustomerFromStorage,
  type CustomerMutationResult,
};

export function findCustomerById(id: string): Customer | null {
  if (!id) return null;

  if (typeof window !== "undefined") {
    try {
      const deletedRaw = sessionStorage.getItem("araya_deleted_customers");
      if (deletedRaw && (JSON.parse(deletedRaw) as string[]).includes(id)) return null;
      const updatedRaw = sessionStorage.getItem("araya_updated_customers");
      if (updatedRaw) {
        const updatedMap: Record<string, Customer> = JSON.parse(updatedRaw);
        if (updatedMap[id]) return updatedMap[id];
      }
      const addedRaw = sessionStorage.getItem("araya_added_customers");
      if (addedRaw) {
        const addedList: Customer[] = JSON.parse(addedRaw);
        const found = addedList.find((c) => c.id === id);
        if (found) return found;
      }
      if (sessionStorage.getItem(CUSTOMERS_DB_SYNCED_KEY) === "true") {
        return null;
      }
    } catch {
      // ignore storage errors
    }
  }

  return initialCustomers.find((c) => c.id === id) || null;
}

/**
 * Pemeriksaan duplikasi pelanggan di sisi klien sesuai PRD v4.2:
 * Anti-duplikasi hanya berdasarkan (partner_id, phone). Email opsional & boleh sama.
 */
export function checkCustomerDuplicates(
  _email: string,
  phone: string,
  excludeId?: string,
  partnerId?: string
): { email?: string; phone?: string } {
  if (typeof window === "undefined") return {};
  try {
    const isSynced = sessionStorage.getItem(CUSTOMERS_DB_SYNCED_KEY) === "true";
    const addedList: Customer[] = JSON.parse(sessionStorage.getItem("araya_added_customers") || "[]");
    const updatesMap: Record<string, Customer> = JSON.parse(sessionStorage.getItem("araya_updated_customers") || "{}");
    const deletedList: string[] = JSON.parse(sessionStorage.getItem("araya_deleted_customers") || "[]");

    const baseList = isSynced
      ? addedList
      : [...addedList, ...initialCustomers.filter((c) => !addedList.some((a) => a.id === c.id))];

    const all = baseList
      .filter((c) => !deletedList.includes(c.id))
      .map((c) => updatesMap[c.id] || c);

    const normPhone = normalizePhoneDigits(phone);
    const targetPartner = partnerId?.trim().toLowerCase();
    const errors: { email?: string; phone?: string } = {};

    for (const c of all) {
      if (excludeId && (c.id === excludeId || c.id === `CUST-${excludeId}` || excludeId.includes(c.id))) continue;
      if (targetPartner) {
        const custPartner = (
          c.partnerId ||
          (c.partnerRole === "PARTNER_SERVICE" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID)
        ).toLowerCase();
        if (custPartner !== targetPartner) continue;
      }
      if (normPhone && c.phone && normalizePhoneDigits(c.phone) === normPhone) {
        errors.phone = "Nomor WhatsApp sudah terdaftar. Gunakan nomor lain.";
      }
    }
    return errors;
  } catch {
    return {};
  }
}

export function subscribeCustomerStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("araya-storage-update", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("araya-storage-update", callback);
  };
}

export const getStoredCustomers = () =>
  typeof window === "undefined" ? "[]" : sessionStorage.getItem("araya_added_customers") || "[]";
export const getServerStoredCustomers = () => "[]";

export const getStoredCustomerUpdates = () =>
  typeof window === "undefined" ? "{}" : sessionStorage.getItem("araya_updated_customers") || "{}";
export const getServerStoredCustomerUpdates = () => "{}";

export const getStoredDeletedCustomers = () =>
  typeof window === "undefined" ? "[]" : sessionStorage.getItem("araya_deleted_customers") || "[]";
export const getServerStoredDeletedCustomers = () => "[]";

export function saveNewCustomerToStorage(newCust: Customer, skipApiSync = false) {
  try {
    const custWithMeta: Customer = {
      ...newCust,
      city: detectCityFromAddress(newCust.address || "", newCust.city || ""),
      email: (newCust.email || "").trim().toLowerCase(),
      source: newCust.source || "Input partner",
      isNew: true,
      createdAt: newCust.createdAt || new Date().toISOString(),
    };
    const existingKeys: string[] = JSON.parse(sessionStorage.getItem("araya_new_customer_keys") || "[]");
    const nextKeys = Array.from(
      new Set([...existingKeys, custWithMeta.id, custWithMeta.email.toLowerCase(), custWithMeta.name.toLowerCase()])
    );
    sessionStorage.setItem("araya_new_customer_keys", JSON.stringify(nextKeys));

    const existing: Customer[] = JSON.parse(sessionStorage.getItem("araya_added_customers") || "[]");
    const updated = [custWithMeta, ...existing.filter((c) => c.id !== custWithMeta.id)];
    sessionStorage.setItem("araya_added_customers", JSON.stringify(updated));
    sessionStorage.setItem("araya_show_toast", "created");
    sessionStorage.setItem("araya_toast_name", custWithMeta.name);
    window.dispatchEvent(new Event("araya-storage-update"));

    if (skipApiSync) return;

    fetch("/api/m4/v1/customers", {
      method: "POST",
      headers: buildClientAuthHeaders(true),
      body: JSON.stringify({
        name: custWithMeta.name,
        email: custWithMeta.email || null,
        phone: sanitizePhoneForApi(custWithMeta.phone),
        address: custWithMeta.address || null,
        partner_id: custWithMeta.partnerId,
      }),
    })
      .then(() => syncCustomersFromDatabase())
      .catch(() => {});
  } catch {
    // ignore storage errors
  }
}

export function saveUpdatedCustomerToStorage(rawCustomer: Customer, skipApiSync = false) {
  try {
    const cleanEmail = rawCustomer.email && rawCustomer.email !== "-" ? rawCustomer.email.trim().toLowerCase() : "";
    const updatedCustomer: Customer = {
      ...rawCustomer,
      city: detectCityFromAddress(rawCustomer.address || "", rawCustomer.city || ""),
      email: cleanEmail,
    };
    const updatesMap: Record<string, Customer> = JSON.parse(sessionStorage.getItem("araya_updated_customers") || "{}");
    updatesMap[updatedCustomer.id] = updatedCustomer;
    sessionStorage.setItem("araya_updated_customers", JSON.stringify(updatesMap));

    const rawAdded = sessionStorage.getItem("araya_added_customers");
    if (rawAdded) {
      const addedList: Customer[] = JSON.parse(rawAdded);
      sessionStorage.setItem(
        "araya_added_customers",
        JSON.stringify(addedList.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c)))
      );
    }

    sessionStorage.setItem("araya_show_toast", "updated");
    sessionStorage.setItem("araya_toast_name", updatedCustomer.name);
    window.dispatchEvent(new Event("araya-storage-update"));

    if (skipApiSync) return;

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(updatedCustomer.id)) {
      fetch(`/api/m4/v1/customers/${updatedCustomer.id}`, {
        method: "PUT",
        headers: buildClientAuthHeaders(true),
        body: JSON.stringify({
          name: updatedCustomer.name,
          email: updatedCustomer.email || null,
          phone: sanitizePhoneForApi(updatedCustomer.phone),
          address: updatedCustomer.address || null,
        }),
      }).catch(() => {});
    }
  } catch {
    // ignore storage errors
  }
}
