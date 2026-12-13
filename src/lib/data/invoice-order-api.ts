import { InvoiceRecord, OrderRecord, OrderStatus } from "@/types/invoice-order";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";
import { evaluateOrderProcessGuard } from "@/lib/invoice-order-helpers";
import {
  getStoredInvoices,
  getStoredOrders,
  updateOrderStatusInStore,
} from "@/lib/data/mock-invoices-orders";
import {
  mapApiInvoiceRowToRecord,
  mapApiOrderRowToRecord,
} from "@/lib/data/invoice-order-mappers";

export { mapApiInvoiceRowToRecord, mapApiOrderRowToRecord };

export interface ApiFallbackOptions {
  allowDevFallback?: boolean;
}

export function isLocalDevFallbackEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true";
}

function resolvePartnerAuthHeader(allowDevFallback: boolean): string | undefined {
  return resolveClientBearerHeader({
    allowMockFallback: allowDevFallback,
    ...(typeof window === "undefined" ? { activeRole: "PARTNER_SERVICE" as const } : {}),
  });
}

function extractInvoiceOrderApiError(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback;
  const rec = json as { error?: { message?: unknown }; message?: unknown };
  if (typeof rec.error?.message === "string" && rec.error.message.trim()) {
    return rec.error.message.trim();
  }
  if (typeof rec.message === "string" && rec.message.trim()) {
    return rec.message.trim();
  }
  return fallback;
}

export async function fetchPartnerInvoicesApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<InvoiceRecord[]> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl("/api/m4/v1/invoices?limit=100", {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.data)) {
        const mapped = (json.data as unknown[]).map(mapApiInvoiceRowToRecord);
        if (mapped.length > 0 || !allowDevFallback) {
          return mapped;
        }
      }
    }
    if (!allowDevFallback) return [];
  } catch {
    if (!allowDevFallback) return [];
  }

  return getStoredInvoices();
}

export async function fetchPartnerOrdersApi(
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<OrderRecord[]> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl("/api/m4/v1/orders?limit=100", {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.data)) {
        const mapped = (json.data as unknown[]).map(mapApiOrderRowToRecord);
        if (mapped.length > 0 || !allowDevFallback) {
          return mapped;
        }
      }
    }
    if (!allowDevFallback) return [];
  } catch {
    if (!allowDevFallback) return [];
  }

  return getStoredOrders();
}

export type OrderStatusUpdateResult =
  | { ok: true; order: OrderRecord; isLocalSimulation?: boolean }
  | { ok: false; status: number; message: string };

/**
 * Memperbarui progres Order Partner (UC-08 / PRO-66) dengan penegakan Guard U-01 & BR-09.
 * Mutasi mock lokal saat 404/network error dikunci ketat hanya untuk mode dev (`isDev`).
 */
export async function updatePartnerOrderStatusApi(
  order: OrderRecord,
  nextStatus: OrderStatus,
  actorLabel: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<OrderStatusUpdateResult> {
  const guard = evaluateOrderProcessGuard(order);
  if (guard.isFinal) {
    return {
      ok: false,
      status: 422,
      message: guard.reason || "Order sudah selesai dan tidak dapat diubah.",
    };
  }
  if (nextStatus === "diproses" && !guard.canProcess) {
    return {
      ok: false,
      status: 422,
      message: "Hanya pesanan berstatus Baru yang dapat diubah menjadi Diproses.",
    };
  }
  if (nextStatus === "selesai" && !guard.canComplete) {
    return {
      ok: false,
      status: 422,
      message: "Pesanan harus berstatus Diproses terlebih dahulu sebelum diselesaikan.",
    };
  }

  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authHeader) headers.Authorization = authHeader;

  try {
    const res = await fetchImpl(`/api/m4/v1/orders/${encodeURIComponent(order.id)}/status`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status: nextStatus }),
    });

    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      if (json?.data && typeof json.data === "object") {
        return { ok: true, order: mapApiOrderRowToRecord(json.data) };
      }
      const updated = updateOrderStatusInStore(order.id, nextStatus, actorLabel);
      return { ok: true, order: updated || { ...order, status: nextStatus, status_updated_at: new Date().toISOString() } };
    }

    if (res.status === 404 && allowDevFallback) {
      const updated = updateOrderStatusInStore(order.id, nextStatus, actorLabel);
      return {
        ok: true,
        order: updated || { ...order, status: nextStatus, status_updated_at: new Date().toISOString() },
        isLocalSimulation: true,
      };
    }

    const errJson = await res.json().catch(() => ({}));
    return {
      ok: false,
      status: res.status,
      message: String(errJson?.error?.message || "Gagal memperbarui status order."),
    };
  } catch {
    if (allowDevFallback) {
      const updated = updateOrderStatusInStore(order.id, nextStatus, actorLabel);
      return {
        ok: true,
        order: updated || { ...order, status: nextStatus, status_updated_at: new Date().toISOString() },
        isLocalSimulation: true,
      };
    }
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk memperbarui status order.",
    };
  }
}

export type ConvertQuotationInvoiceResult =
  | { ok: true; invoice: InvoiceRecord }
  | { ok: false; status: number; message: string };

/**
 * Menerbitkan Invoice Belum lunas + kode lacak 8 digit dari Penawaran Disetujui (POST /quotations/[id]/convert).
 */
export async function convertQuotationToInvoiceApi(
  quotationId: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<ConvertQuotationInvoiceResult> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(quotationId)}/convert`, {
      method: "POST",
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && json.data) {
      return { ok: true, invoice: mapApiInvoiceRowToRecord(json.data) };
    }
    return {
      ok: false,
      status: res.status,
      message: String(json?.error?.message || "Gagal menerbitkan invoice dari penawaran."),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk menerbitkan invoice.",
    };
  }
}

export type FetchDetailResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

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

export async function sendInvoiceViaWhatsAppApi(
  invoiceId: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<{ whatsappUrl: string; invoice?: InvoiceRecord } | null> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl(`/api/m4/v1/invoices/${encodeURIComponent(invoiceId)}/send`, {
      method: "POST",
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && json.data?.whatsapp_url) {
        return {
          whatsappUrl: String(json.data.whatsapp_url),
          invoice: json.data.invoice ? mapApiInvoiceRowToRecord(json.data.invoice) : undefined,
        };
      }
    }
  } catch {
    /* fallback handled by caller */
  }
  return null;
}
