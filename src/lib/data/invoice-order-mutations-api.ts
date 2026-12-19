import { InvoiceRecord, OrderRecord, OrderStatus } from "@/types/invoice-order";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";
import {
  evaluateOrderProcessGuard,
  sanitizeInvoiceOrderErrorMessage,
} from "@/lib/invoice-order-helpers";
import { updateOrderStatusInStore } from "@/lib/data/mock-invoices-orders";
import {
  mapApiInvoiceRowToRecord,
  mapApiOrderRowToRecord,
} from "@/lib/data/invoice-order-mappers";

export interface ApiFallbackOptions {
  allowDevFallback?: boolean;
}

export function isLocalDevFallbackEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true";
}

export function resolvePartnerAuthHeader(allowDevFallback: boolean): string | undefined {
  return resolveClientBearerHeader({
    allowMockFallback: allowDevFallback,
    ...(typeof window === "undefined" ? { activeRole: "PARTNER_SERVICE" as const } : {}),
  });
}

export function extractInvoiceOrderApiError(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback;
  const rec = json as { error?: { message?: unknown }; message?: unknown };
  if (typeof rec.error?.message === "string" && rec.error.message.trim()) {
    return sanitizeInvoiceOrderErrorMessage(rec.error.message, fallback);
  }
  if (typeof rec.message === "string" && rec.message.trim()) {
    return sanitizeInvoiceOrderErrorMessage(rec.message, fallback);
  }
  return fallback;
}

export type OrderStatusUpdateResult =
  | { ok: true; order: OrderRecord; isLocalSimulation?: boolean }
  | { ok: false; status: number; message: string };

/**
 * Memperbarui progres Order Partner (UC-08) satu arah: Baru -> Diproses -> Selesai.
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
      return {
        ok: true,
        order: updated || { ...order, status: nextStatus, status_updated_at: new Date().toISOString() },
      };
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
      message: extractInvoiceOrderApiError(errJson, "Gagal memperbarui status order."),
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
      message: extractInvoiceOrderApiError(json, "Gagal menerbitkan invoice dari penawaran."),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk menerbitkan invoice.",
    };
  }
}

export type SendInvoiceWhatsAppResult =
  | { ok: true; whatsappUrl: string; invoice?: InvoiceRecord }
  | { ok: false; status: number; message: string };

/**
 * Memanggil POST /invoices/[id]/send dan mendukung kedua nama field respons (`wa_url` & `whatsapp_url`).
 */
export async function sendInvoiceViaWhatsAppResultApi(
  invoiceId: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<SendInvoiceWhatsAppResult> {
  const allowDevFallback = options?.allowDevFallback ?? isLocalDevFallbackEnabled();
  const authHeader = resolvePartnerAuthHeader(allowDevFallback);
  try {
    const res = await fetchImpl(`/api/m4/v1/invoices/${encodeURIComponent(invoiceId)}/send`, {
      method: "POST",
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => null);
    const rawUrl = json?.data?.wa_url ?? json?.data?.whatsapp_url;
    if (res.ok && json?.success && typeof rawUrl === "string" && rawUrl.trim()) {
      return {
        ok: true,
        whatsappUrl: rawUrl.trim(),
        invoice: json.data.invoice ? mapApiInvoiceRowToRecord(json.data.invoice) : undefined,
      };
    }
    return {
      ok: false,
      status: res.status,
      message: extractInvoiceOrderApiError(json, "Gagal menyiapkan tautan WhatsApp invoice."),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server untuk mengirim invoice ke WhatsApp.",
    };
  }
}

export async function sendInvoiceViaWhatsAppApi(
  invoiceId: string,
  fetchImpl: typeof fetch = fetch,
  options?: ApiFallbackOptions
): Promise<{ whatsappUrl: string; invoice?: InvoiceRecord } | null> {
  const res = await sendInvoiceViaWhatsAppResultApi(invoiceId, fetchImpl, options);
  return res.ok ? { whatsappUrl: res.whatsappUrl, invoice: res.invoice } : null;
}
