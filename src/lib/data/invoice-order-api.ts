import { InvoiceRecord, OrderRecord } from "@/types/invoice-order";
import { getStoredDevRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { getStoredInvoices, getStoredOrders } from "@/lib/data/mock-invoices-orders";
import {
  mapApiInvoiceRowToRecord,
  mapApiOrderRowToRecord,
} from "@/lib/data/invoice-order-mappers";
import {
  ApiFallbackOptions,
  extractInvoiceOrderApiError,
  isLocalDevFallbackEnabled,
  resolvePartnerAuthHeader,
} from "@/lib/data/invoice-order-mutations-api";

export { mapApiInvoiceRowToRecord, mapApiOrderRowToRecord };
export type {
  ApiFallbackOptions,
  ConvertQuotationInvoiceResult,
  OrderStatusUpdateResult,
  SendInvoiceWhatsAppResult,
} from "@/lib/data/invoice-order-mutations-api";
export {
  convertQuotationToInvoiceApi,
  isLocalDevFallbackEnabled,
  sendInvoiceViaWhatsAppApi,
  sendInvoiceViaWhatsAppResultApi,
  updatePartnerOrderStatusApi,
} from "@/lib/data/invoice-order-mutations-api";

const MAX_LIST_PAGES = 10;
const PAGE_LIMIT = 100;

export type FetchListResult<T> =
  | { ok: true; items: T[] }
  | { ok: false; status: number; message: string; items: T[] };

export type FetchDetailResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

/** Menyaring data fallback dev agar Partner Produk tidak pernah melihat mock milik Partner Jasa. */
function filterFallbackByActivePartner<T extends { partner_id: string }>(items: T[]): T[] {
  if (typeof window === "undefined") return items;
  const role = getStoredDevRole();
  if (role === "ADMIN") return [];
  const activePartnerId = partnerService.resolveDefaultPartnerForRole(role).partner_id.toLowerCase();
  return items.filter((item) => item.partner_id.toLowerCase() === activePartnerId);
}

async function fetchAllPaginated<T>(
  endpoint: string,
  mapper: (raw: unknown) => T,
  fetchImpl: typeof fetch,
  authHeader: string | undefined,
  fallbackError: string
): Promise<{ ok: true; items: T[] } | { ok: false; status: number; message: string }> {
  const allItems: T[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= MAX_LIST_PAGES) {
    const res = await fetchImpl(`${endpoint}?page=${page}&limit=${PAGE_LIMIT}`, {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !Array.isArray(json.data)) {
      return {
        ok: false,
        status: res.status,
        message: extractInvoiceOrderApiError(json, fallbackError),
      };
    }
    allItems.push(...(json.data as unknown[]).map(mapper));
    const metaTotalPages = Number(json.meta?.totalPages ?? json.meta?.total_pages ?? 1);
    totalPages = Number.isFinite(metaTotalPages) && metaTotalPages >= 1 ? metaTotalPages : 1;
    if ((json.data as unknown[]).length < PAGE_LIMIT) break;
    page += 1;
  }

  return { ok: true, items: allItems };
}

export async function fetchPartnerInvoicesResultApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<FetchListResult<InvoiceRecord>> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const result = await fetchAllPaginated(
      "/api/m4/v1/invoices",
      mapApiInvoiceRowToRecord,
      fetchImpl,
      authHeader,
      "Gagal memuat daftar invoice."
    );
    if (result.ok) {
      // Respons 200 OK dengan array kosong valid dari DB — jangan pernah ditimpa data mock.
      return { ok: true, items: result.items };
    }
    if (allowDevFallback && result.status >= 500) {
      return {
        ok: false,
        status: result.status,
        message: result.message,
        items: filterFallbackByActivePartner(getStoredInvoices()),
      };
    }
    return { ok: false, status: result.status, message: result.message, items: [] };
  } catch {
    if (allowDevFallback) {
      return {
        ok: false,
        status: 0,
        message: "Koneksi ke server sedang terganggu. Menampilkan data tersimpan sementara.",
        items: filterFallbackByActivePartner(getStoredInvoices()),
      };
    }
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk memuat daftar invoice.",
      items: [],
    };
  }
}

export async function fetchPartnerInvoicesApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<InvoiceRecord[]> {
  const result = await fetchPartnerInvoicesResultApi(fetchImpl, options);
  return result.items;
}

export async function fetchPartnerOrdersResultApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<FetchListResult<OrderRecord>> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const result = await fetchAllPaginated(
      "/api/m4/v1/orders",
      mapApiOrderRowToRecord,
      fetchImpl,
      authHeader,
      "Gagal memuat daftar order."
    );
    if (result.ok) {
      return { ok: true, items: result.items };
    }
    if (allowDevFallback && result.status >= 500) {
      return {
        ok: false,
        status: result.status,
        message: result.message,
        items: filterFallbackByActivePartner(getStoredOrders()),
      };
    }
    return { ok: false, status: result.status, message: result.message, items: [] };
  } catch {
    if (allowDevFallback) {
      return {
        ok: false,
        status: 0,
        message: "Koneksi ke server sedang terganggu. Menampilkan data tersimpan sementara.",
        items: filterFallbackByActivePartner(getStoredOrders()),
      };
    }
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk memuat daftar order.",
      items: [],
    };
  }
}

export async function fetchPartnerOrdersApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<OrderRecord[]> {
  const result = await fetchPartnerOrdersResultApi(fetchImpl, options);
  return result.items;
}

export async function fetchPartnerInvoiceDetailResultApi(
  id: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<FetchDetailResult<InvoiceRecord>> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl(`/api/m4/v1/invoices/${encodeURIComponent(id)}`, {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json.data) {
      return { ok: true, data: mapApiInvoiceRowToRecord(json.data) };
    }
    return {
      ok: false,
      status: res.status,
      message: extractInvoiceOrderApiError(
        json,
        res.status === 403
          ? "Anda tidak memiliki izin untuk mengakses invoice milik partner lain."
          : "Data invoice tidak ditemukan."
      ),
    };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server invoice." };
  }
}

export async function fetchPartnerInvoiceDetailApi(
  id: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<InvoiceRecord | null> {
  const result = await fetchPartnerInvoiceDetailResultApi(id, fetchImpl, options);
  return result.ok ? result.data : null;
}

export async function fetchPartnerOrderDetailResultApi(
  id: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<FetchDetailResult<OrderRecord>> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl(`/api/m4/v1/orders/${encodeURIComponent(id)}`, {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json.data) {
      return { ok: true, data: mapApiOrderRowToRecord(json.data) };
    }
    return {
      ok: false,
      status: res.status,
      message: extractInvoiceOrderApiError(
        json,
        res.status === 403
          ? "Anda tidak memiliki izin untuk mengakses pesanan milik partner lain."
          : "Data pesanan tidak ditemukan."
      ),
    };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server pesanan." };
  }
}

export async function fetchPartnerOrderDetailApi(
  id: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<OrderRecord | null> {
  const result = await fetchPartnerOrderDetailResultApi(id, fetchImpl, options);
  return result.ok ? result.data : null;
}
