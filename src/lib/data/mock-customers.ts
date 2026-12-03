import { Customer } from "@/types/customer";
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
  mapDatabaseRowToCustomer,
  type DbCustomerRow,
} from "@/lib/data/mock-customers-data";

export {
  initialCustomers,
  getCustomerInitials,
  detectCityFromAddress,
  getCustomerAvatarBg,
  normalizePhoneDigits,
  sanitizePhoneForApi,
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
    const addedList: Customer[] = JSON.parse(sessionStorage.getItem("araya_added_customers") || "[]");
    const updatesMap: Record<string, Customer> = JSON.parse(sessionStorage.getItem("araya_updated_customers") || "{}");
    const deletedList: string[] = JSON.parse(sessionStorage.getItem("araya_deleted_customers") || "[]");

    const all = [...addedList, ...initialCustomers.filter((c) => !addedList.some((a) => a.id === c.id))]
      .filter((c) => !deletedList.includes(c.id))
      .map((c) => updatesMap[c.id] || c);

    const normPhone = normalizePhoneDigits(phone);
    const targetPartner = partnerId?.trim().toLowerCase();
    const errors: { email?: string; phone?: string } = {};

    for (const c of all) {
      if (excludeId && (c.id === excludeId || c.id === `CUST-${excludeId}` || excludeId.includes(c.id))) continue;
      if (targetPartner) {
        const custPartner = (c.partnerId || (c.partnerRole === "PARTNER_SERVICE" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID)).toLowerCase();
        if (custPartner !== targetPartner) continue;
      }
      if (normPhone && c.phone && normalizePhoneDigits(c.phone) === normPhone) {
        errors.phone = "Nomor WhatsApp sudah terdaftar pada partner ini.";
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

const DEV_AUTH_HEADER = "Bearer mock-admin-token";

export async function syncCustomersFromDatabase(): Promise<Customer[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/api/m4/v1/customers?limit=100", {
      headers: { Authorization: DEV_AUTH_HEADER },
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (!json.success || !Array.isArray(json.data)) return [];

    const newKeys: string[] = JSON.parse(sessionStorage.getItem("araya_new_customer_keys") || "[]");
    const dbItems: Customer[] = (json.data as DbCustomerRow[]).map((row) =>
      mapDatabaseRowToCustomer(row, newKeys)
    );

    const localItems: Customer[] = JSON.parse(sessionStorage.getItem("araya_added_customers") || "[]");
    const unsyncedLocal = localItems.filter(
      (loc) =>
        loc.id.startsWith("CUST-") &&
        !dbItems.some(
          (db) =>
            db.id === loc.id ||
            (normalizePhoneDigits(db.phone) === normalizePhoneDigits(loc.phone) &&
              (db.partnerId || "") === (loc.partnerId || "")) ||
            db.name.toLowerCase() === loc.name.toLowerCase()
        )
    );
    const merged = [...unsyncedLocal, ...dbItems].sort((a, b) => {
      const timeA = Number.isFinite(a.createdAt ? new Date(a.createdAt).getTime() : 0)
        ? new Date(a.createdAt || 0).getTime()
        : 0;
      const timeB = Number.isFinite(b.createdAt ? new Date(b.createdAt).getTime() : 0)
        ? new Date(b.createdAt || 0).getTime()
        : 0;
      return timeB - timeA;
    });

    sessionStorage.setItem("araya_added_customers", JSON.stringify(merged));
    window.dispatchEvent(new Event("araya-storage-update"));
    return merged;
  } catch {
    return [];
  }
}

export function saveNewCustomerToStorage(newCust: Customer, skipApiSync = false) {
  try {
    const custWithMeta: Customer = {
      ...newCust,
      city: detectCityFromAddress(newCust.address || "", newCust.city || "Bandung"),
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
    const updated = [custWithMeta, ...existing.filter((c) => c.name !== custWithMeta.name)];
    sessionStorage.setItem("araya_added_customers", JSON.stringify(updated));
    sessionStorage.setItem("araya_show_toast", "created");
    sessionStorage.setItem("araya_toast_name", custWithMeta.name);
    window.dispatchEvent(new Event("araya-storage-update"));

    if (skipApiSync) return;

    fetch("/api/m4/v1/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: DEV_AUTH_HEADER },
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
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: DEV_AUTH_HEADER },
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

export function deleteCustomerFromStorage(targetId: string) {
  try {
    const deletedList: string[] = JSON.parse(sessionStorage.getItem("araya_deleted_customers") || "[]");
    if (!deletedList.includes(targetId)) {
      sessionStorage.setItem("araya_deleted_customers", JSON.stringify([...deletedList, targetId]));
    }

    const rawAdded = sessionStorage.getItem("araya_added_customers");
    if (rawAdded) {
      const addedList: Customer[] = JSON.parse(rawAdded);
      sessionStorage.setItem(
        "araya_added_customers",
        JSON.stringify(addedList.filter((c) => c.id !== targetId))
      );
    }

    window.dispatchEvent(new Event("araya-storage-update"));

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      fetch(`/api/m4/v1/customers/${targetId}`, {
        method: "DELETE",
        headers: { Authorization: DEV_AUTH_HEADER },
      }).catch(() => {});
    }
  } catch {
    // ignore storage errors
  }
}
