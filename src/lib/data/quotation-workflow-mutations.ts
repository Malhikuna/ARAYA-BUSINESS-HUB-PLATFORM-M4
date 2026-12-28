import { DbQuotationRow, Quotation } from "@/types/quotation";
import { downloadQuotationDetailPdf } from "@/lib/export-quotation-pdf";
import {
  approveQuotationInStorage,
  mapDatabaseRowToQuotation,
  markQuotationAsSentInStorage,
  saveUpdatedQuotationToStorage,
} from "@/lib/data/mock-quotations";
import {
  buildCustomerApprovalWhatsAppUrl,
  isUuid,
  resolveQuotationAuthHeader,
} from "@/lib/quotation-workflow-helpers";

export type QuotationActionResult<T = Quotation> =
  | { ok: true; data: T; whatsappUrl?: string }
  | { ok: false; status: number; message: string };

/**
 * Mengekstrak pesan error API penawaran beserta detail field pertama dari `error.fields`.
 */
export function extractQuotationApiError(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback;
  const record = json as {
    error?: { message?: unknown; fields?: Record<string, unknown> | null };
    message?: unknown;
  };
  const baseMessage =
    typeof record.error?.message === "string" && record.error.message.trim()
      ? record.error.message.trim()
      : typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : fallback;

  const fieldEntries: string[] = [];
  if (record.error?.fields && typeof record.error.fields === "object") {
    for (const val of Object.values(record.error.fields)) {
      if (typeof val === "string" && val.trim()) fieldEntries.push(val.trim());
    }
  }
  const firstField = fieldEntries[0];
  return firstField && !baseMessage.includes(firstField)
    ? `${baseMessage} (${firstField})`
    : baseMessage;
}

export function buildQuotationJsonHeaders(): Record<string, string> {
  const authHeader = resolveQuotationAuthHeader();
  return authHeader
    ? { "Content-Type": "application/json", Authorization: authHeader }
    : { "Content-Type": "application/json" };
}

export function buildQuotationAuthHeaders(): Record<string, string> | undefined {
  const authHeader = resolveQuotationAuthHeader();
  return authHeader ? { Authorization: authHeader } : undefined;
}

export async function sendQuotationViaWhatsAppApi(
  quotation: Quotation,
  senderName: string,
  fetchImpl: typeof fetch = fetch
): Promise<QuotationActionResult<Quotation>> {
  const fallbackWaUrl = buildCustomerApprovalWhatsAppUrl({
    phone: quotation.customer_phone,
    customerName: quotation.customer_name,
    senderName,
    quotationId: quotation.id,
    quotationNumber: quotation.quotation_number,
    title: quotation.permintaan_title || quotation.items[0]?.name || "layanan jasa",
    totalAmount: quotation.total_amount,
    validUntil: quotation.valid_until,
  });

  if (!fallbackWaUrl) {
    return { ok: false, status: 422, message: "Nomor WhatsApp pelanggan tidak valid atau belum tersedia." };
  }

  if (isUuid(quotation.id)) {
    const authHeader = resolveQuotationAuthHeader();
    try {
      const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(quotation.id)}/send-whatsapp`, {
        method: "POST",
        headers: authHeader ? { Authorization: authHeader } : undefined,
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        const data = json?.data || {};
        const updated = data.quotation
          ? mapDatabaseRowToQuotation(data.quotation as DbQuotationRow)
          : { ...quotation, status: "terkirim" as const, sent_at: quotation.sent_at || new Date().toISOString() };
        markQuotationAsSentInStorage(quotation.id, updated.sent_at);
        const resolvedWaUrl =
          typeof data.wa_url === "string" && data.wa_url
            ? data.wa_url
            : typeof data.whatsapp_url === "string" && data.whatsapp_url
            ? data.whatsapp_url
            : fallbackWaUrl;
        return {
          ok: true,
          data: updated,
          whatsappUrl: resolvedWaUrl,
        };
      }

      const errJson = await res.json().catch(() => ({}));
      return {
        ok: false,
        status: res.status,
        message: extractQuotationApiError(errJson, "Gagal mengirim penawaran ke WhatsApp."),
      };
    } catch {
      return { ok: false, status: 0, message: "Tidak dapat terhubung ke endpoint kirim WhatsApp." };
    }
  }

  const now = quotation.sent_at || new Date().toISOString();
  markQuotationAsSentInStorage(quotation.id, now);
  return { ok: true, data: { ...quotation, status: "terkirim", sent_at: now, updated_at: now }, whatsappUrl: fallbackWaUrl };
}

export async function approveQuotationByPartnerApi(
  quotation: Quotation,
  fetchImpl: typeof fetch = fetch
): Promise<QuotationActionResult<Quotation>> {
  if (isUuid(quotation.id)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(quotation.id)}/approve`, {
        method: "POST",
        headers: buildQuotationAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success || !json.data) {
        return {
          ok: false,
          status: res.status,
          message: extractQuotationApiError(json, "Gagal menandai penawaran sebagai disetujui."),
        };
      }
      const mapped = mapDatabaseRowToQuotation(json.data as DbQuotationRow);
      approveQuotationInStorage(quotation.id, mapped.approved_at);
      return { ok: true, data: mapped };
    } catch {
      return { ok: false, status: 0, message: "Tidak dapat terhubung ke endpoint persetujuan penawaran." };
    }
  }

  const now = new Date().toISOString();
  approveQuotationInStorage(quotation.id, now);
  return { ok: true, data: { ...quotation, status: "disetujui", approved_at: now, updated_at: now } };
}

export async function updateQuotationViaApi(
  updated: Quotation,
  fetchImpl: typeof fetch = fetch,
  options?: { includeItems?: boolean }
): Promise<QuotationActionResult<Quotation>> {
  const reverted: Quotation = {
    ...updated,
    status: "draf",
    sent_at: undefined,
    tax_rate: 0,
    tax_amount: 0,
    total_amount: Math.max(0, updated.subtotal - (updated.discount_amount || 0)),
    updated_at: new Date().toISOString(),
  };

  if (isUuid(updated.id)) {
    const shouldIncludeItems =
      options?.includeItems !== false && reverted.items.every((it) => isUuid(it.product_service_id));
    try {
      const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(updated.id)}`, {
        method: "PUT",
        headers: buildQuotationJsonHeaders(),
        body: JSON.stringify({
          quotation_date: reverted.quotation_date,
          valid_until: reverted.valid_until || null,
          notes: reverted.notes || null,
          ...(shouldIncludeItems
            ? {
                items: (() => {
                  let remainingDiscount = Math.max(0, Number(reverted.discount_amount || 0));
                  return reverted.items.map((it) => {
                    const lineGross = Math.max(0, it.quantity * it.unit_price);
                    const lineDiscount = Math.min(remainingDiscount, lineGross);
                    remainingDiscount = Math.max(0, remainingDiscount - lineDiscount);
                    return {
                      product_service_id: it.product_service_id,
                      description: it.description ? `${it.name} — ${it.description}` : it.name,
                      quantity: it.quantity,
                      unit_price: it.unit_price,
                      discount_amount: lineDiscount,
                      tax_rate: 0,
                    };
                  });
                })(),
              }
            : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success || !json.data) {
        return {
          ok: false,
          status: res.status,
          message: extractQuotationApiError(json, "Gagal menyimpan perubahan penawaran."),
        };
      }
      const mapped = mapDatabaseRowToQuotation(json.data as DbQuotationRow);
      saveUpdatedQuotationToStorage(mapped);
      return { ok: true, data: mapped };
    } catch {
      return { ok: false, status: 0, message: "Tidak dapat terhubung ke server penawaran." };
    }
  }

  saveUpdatedQuotationToStorage(reverted);
  return { ok: true, data: reverted };
}

/**
 * Mengunduh PDF penawaran langsung dari endpoint resmi GET /api/m4/v1/quotations/[id]/pdf (PRD §6.2).
 * Fallback ke generator client lokal hanya bila ID bukan UUID DB.
 */
export async function downloadQuotationPdfFromApi(
  quotation: Quotation,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isUuid(quotation.id)) {
    downloadQuotationDetailPdf(quotation);
    return { ok: true };
  }
  try {
    const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(quotation.id)}/pdf`, {
      headers: buildQuotationAuthHeaders(),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return {
        ok: false,
        message: extractQuotationApiError(errJson, "Gagal mengunduh dokumen PDF penawaran."),
      };
    }
    const blob = await res.blob();
    const safeDoc = quotation.quotation_number.replace(/[^a-zA-Z0-9-_]/g, "-");
    if (typeof window !== "undefined") {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `penawaran-${safeDoc}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return { ok: true };
  } catch {
    return { ok: false, message: "Tidak dapat terhubung ke server untuk mengunduh PDF penawaran." };
  }
}
