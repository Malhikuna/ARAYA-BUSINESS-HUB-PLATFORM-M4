import { DbQuotationRow, Quotation } from "@/types/quotation";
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
        return {
          ok: true,
          data: updated,
          whatsappUrl: typeof data.whatsapp_url === "string" && data.whatsapp_url ? data.whatsapp_url : fallbackWaUrl,
        };
      }

      const errJson = await res.json().catch(() => ({}));
      return { ok: false, status: res.status, message: String(errJson?.error?.message || "Gagal mengirim penawaran ke WhatsApp.") };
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
          message: String(json?.error?.message || "Gagal menandai penawaran sebagai disetujui."),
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
  fetchImpl: typeof fetch = fetch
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
    try {
      const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(updated.id)}`, {
        method: "PUT",
        headers: buildQuotationJsonHeaders(),
        body: JSON.stringify({
          quotation_date: reverted.quotation_date,
          valid_until: reverted.valid_until || null,
          notes: reverted.notes || null,
          items: reverted.items.every((it) => isUuid(it.product_service_id))
            ? reverted.items.map((it) => ({
                product_service_id: it.product_service_id,
                description: it.description ? `${it.name} — ${it.description}` : it.name,
                quantity: it.quantity,
                unit_price: it.unit_price,
                discount_amount: 0,
                tax_rate: 0,
              }))
            : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success || !json.data) {
        return {
          ok: false,
          status: res.status,
          message: String(json?.error?.message || "Gagal menyimpan perubahan penawaran."),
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
