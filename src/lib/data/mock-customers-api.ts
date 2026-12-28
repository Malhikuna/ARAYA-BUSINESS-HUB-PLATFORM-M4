import { Customer } from "@/types/customer";
import { buildClientAuthHeaders } from "@/lib/auth/client-auth-header";
import { fetchAllPaginatedPages } from "@/lib/pagination-helpers";
import {
  mapDatabaseRowToCustomer,
  type DbCustomerRow,
} from "@/lib/data/mock-customers-data";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CUSTOMERS_DB_SYNCED_KEY = "araya_customers_db_synced";

export interface CustomerMutationResult {
  ok: boolean;
  status?: number;
  code?: string;
  message?: string;
}

function extractCustomerApiError(
  json: unknown,
  fallback: string
): { code: string; message: string } {
  if (!json || typeof json !== "object") return { code: "API_ERROR", message: fallback };
  const record = json as {
    error?: { code?: unknown; message?: unknown };
    message?: unknown;
  };
  const code = typeof record.error?.code === "string" ? record.error.code : "API_ERROR";
  const message =
    typeof record.error?.message === "string" && record.error.message.trim()
      ? record.error.message.trim()
      : typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : fallback;
  return { code, message };
}

export const getCustomersDbSynced = () =>
  typeof window === "undefined" ? "false" : sessionStorage.getItem(CUSTOMERS_DB_SYNCED_KEY) || "false";
export const getServerCustomersDbSynced = () => "false";

/**
 * Menyinkronkan daftar pelanggan dari database PostgreSQL sesuai role/JWT aktif (BR-03).
 * Menyimpan hanya data aktual DB agar data mock statis tidak bercampur saat DB aktif.
 */
export async function syncCustomersFromDatabase(
  fetchImpl: typeof fetch = fetch
): Promise<Customer[]> {
  if (typeof window === "undefined" && fetchImpl === fetch) return [];
  try {
    const result = await fetchAllPaginatedPages<DbCustomerRow>({
      baseUrl: "/api/m4/v1/customers",
      headers: buildClientAuthHeaders(),
      fetchImpl,
      fallbackError: "Gagal memuat daftar pelanggan.",
    });
    if (!result.ok) return [];

    const newKeys: string[] =
      typeof window !== "undefined"
        ? JSON.parse(sessionStorage.getItem("araya_new_customer_keys") || "[]")
        : [];
    const dbItems: Customer[] = result.rows
      .map((row) => mapDatabaseRowToCustomer(row, newKeys))
      .sort((a, b) => {
        const timeA = Number.isFinite(a.createdAt ? new Date(a.createdAt).getTime() : 0)
          ? new Date(a.createdAt || 0).getTime()
          : 0;
        const timeB = Number.isFinite(b.createdAt ? new Date(b.createdAt).getTime() : 0)
          ? new Date(b.createdAt || 0).getTime()
          : 0;
        return timeB - timeA;
      });

    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("araya_added_customers", JSON.stringify(dbItems));
        sessionStorage.setItem(CUSTOMERS_DB_SYNCED_KEY, "true");
        sessionStorage.removeItem("araya_updated_customers");
        sessionStorage.removeItem("araya_deleted_customers");
        window.dispatchEvent(new Event("araya-storage-update"));
      } catch {
        /* ignore storage errors */
      }
    }
    return dbItems;
  } catch {
    return [];
  }
}

export async function fetchCustomerByIdFromDatabase(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; customer: Customer } | { ok: false; status: number; message: string }> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, status: 404, message: "Pelanggan tidak ditemukan." };
  }
  try {
    const res = await fetchImpl(`/api/m4/v1/customers/${encodeURIComponent(id)}`, {
      headers: buildClientAuthHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json.data) {
      const err = extractCustomerApiError(json, `Gagal memuat detail pelanggan (HTTP ${res.status}).`);
      return { ok: false, status: res.status, message: err.message };
    }
    const newKeys: string[] =
      typeof window !== "undefined"
        ? JSON.parse(sessionStorage.getItem("araya_new_customer_keys") || "[]")
        : [];
    return { ok: true, customer: mapDatabaseRowToCustomer(json.data as DbCustomerRow, newKeys) };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server pelanggan." };
  }
}

/**
 * Menghapus pelanggan di backend terlebih dahulu sebelum memperbarui cache UI.
 * Melaporkan error server (400 CANNOT_DELETE_CUSTOMER, 403 FORBIDDEN, network) secara jujur.
 */
export async function deleteCustomerFromStorage(
  targetId: string,
  fetchImpl: typeof fetch = fetch
): Promise<CustomerMutationResult> {
  if (UUID_REGEX.test(targetId)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/customers/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
        headers: buildClientAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const err = extractCustomerApiError(json, `Gagal menghapus pelanggan (HTTP ${res.status}).`);
        return { ok: false, status: res.status, code: err.code, message: err.message };
      }
    } catch {
      return {
        ok: false,
        status: 0,
        code: "NETWORK_ERROR",
        message: "Gagal terhubung ke server. Data pelanggan belum dihapus.",
      };
    }
  }

  if (typeof window !== "undefined") {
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
    } catch {
      /* ignore storage errors */
    }
  }
  return { ok: true };
}
