import { PermintaanItem } from "@/types/permintaan";
import { ProductItem } from "@/types/product";
import { DbQuotationRow, Quotation, QuotationFormItem } from "@/types/quotation";
import {
  applyQuotationStorageOverlay,
  mapDatabaseRowToQuotation,
  saveNewQuotationToStorage,
} from "@/lib/data/mock-quotations";
import { getStoredPermintaan, updatePermintaanStatus } from "@/lib/data/mock-permintaan";
import {
  ApiServiceRequestPrefillRow,
  buildCustomerApprovalWhatsAppUrl,
  calculateLinePpnRupiah,
  DEFAULT_QUOTATION_PPN_RATE,
  filterActivePartnerServices,
  formatRequestDisplayCode,
  isUuid,
  mapServiceRequestRowToPrefill,
  normalizeWhatsAppTo62,
  resolveQuotationAuthHeader,
} from "@/lib/quotation-workflow-helpers";
import {
  approveQuotationByPartnerApi,
  buildQuotationAuthHeaders,
  buildQuotationJsonHeaders,
  sendQuotationViaWhatsAppApi,
  updateQuotationViaApi,
  type QuotationActionResult,
} from "@/lib/data/quotation-workflow-mutations";

export {
  approveQuotationByPartnerApi,
  buildCustomerApprovalWhatsAppUrl,
  calculateLinePpnRupiah,
  DEFAULT_QUOTATION_PPN_RATE,
  filterActivePartnerServices,
  formatRequestDisplayCode,
  isUuid,
  mapServiceRequestRowToPrefill,
  normalizeWhatsAppTo62,
  resolveQuotationAuthHeader,
  sendQuotationViaWhatsAppApi,
  updateQuotationViaApi,
  type QuotationActionResult,
};

export async function fetchServiceRequestPrefill(
  requestId: string,
  fetchImpl: typeof fetch = fetch
): Promise<PermintaanItem | null> {
  const trimmed = requestId.trim();
  if (!trimmed) return null;

  if (isUuid(trimmed)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/service-requests/${encodeURIComponent(trimmed)}`, {
        headers: buildQuotationAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && json.data) {
          return mapServiceRequestRowToPrefill(json.data as ApiServiceRequestPrefillRow);
        }
      }
    } catch {
      /* fallback ke storage lokal */
    }
  }

  return getStoredPermintaan().find((p) => p.id.toLowerCase() === trimmed.toLowerCase()) || null;
}

export async function fetchPartnerActiveServices(
  fetchImpl: typeof fetch = fetch
): Promise<ProductItem[]> {
  try {
    const res = await fetchImpl("/api/m4/v1/products?type=SERVICE&is_active=true&limit=100", {
      headers: buildQuotationAuthHeaders(),
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) return [];
    const mapped: ProductItem[] = json.data.map(
      (row: {
        id: string;
        sku: string;
        name: string;
        type: string;
        price: string | number;
        description?: string | null;
        is_active?: boolean;
        unit?: string;
        created_at?: string;
      }) => ({
        id: row.id,
        sku: row.sku,
        name: row.name,
        category: row.type === "PRODUCT" ? "Produk" : "Jasa",
        price: typeof row.price === "string" ? row.price : Number(row.price).toFixed(2),
        description: row.description || "",
        status: row.is_active !== false ? "Aktif" : "Nonaktif",
        unit: row.unit || "Paket",
        createdAt: row.created_at || new Date().toISOString(),
      })
    );
    return filterActivePartnerServices(mapped);
  } catch {
    return [];
  }
}

export async function createQuotationViaApi(
  params: {
    permintaan: PermintaanItem;
    customerId: string;
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    customerAddress?: string;
    quotationNumber: string;
    quotationDate: string;
    validUntil: string;
    notes: string;
    items: QuotationFormItem[];
    subtotal: number;
    taxRate?: number;
    taxAmount?: number;
    totalAmount: number;
  },
  fetchImpl: typeof fetch = fetch
): Promise<QuotationActionResult<Quotation>> {
  const effectiveTaxRate = 0;
  const effectiveTaxAmount = 0;
  const canCallApi =
    (isUuid(params.permintaan.id) || isUuid(params.customerId)) &&
    params.items.every((it) => isUuid(it.product_service_id));

  if (canCallApi) {
    const body = {
      ...(isUuid(params.permintaan.id) ? { service_request_id: params.permintaan.id } : {}),
      ...(isUuid(params.customerId) ? { customer_id: params.customerId } : {}),
      quotation_date: params.quotationDate,
      valid_until: params.validUntil,
      status: "draf" as const,
      notes: params.notes || undefined,
      items: params.items.map((it) => ({
        product_service_id: it.product_service_id,
        description: it.description ? `${it.name} — ${it.description}` : it.name,
        quantity: it.quantity,
        unit_price: it.unit_price,
        discount_amount: 0,
        tax_rate: effectiveTaxRate,
      })),
    };

    try {
      const res = await fetchImpl("/api/m4/v1/quotations", {
        method: "POST",
        headers: buildQuotationJsonHeaders(),
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json?.success || !json.data) {
        return {
          ok: false,
          status: res.status,
          message: String(json?.error?.message || "Gagal menyimpan draf penawaran ke server."),
        };
      }

      const mapped = mapDatabaseRowToQuotation(json.data as DbQuotationRow);
      const saved: Quotation = {
        ...mapped,
        tax_rate: effectiveTaxRate,
        service_request_id: mapped.service_request_id || (isUuid(params.permintaan.id) ? params.permintaan.id : undefined),
        permintaan_id: mapped.permintaan_id || params.permintaan.id,
        permintaan_title: mapped.permintaan_title || params.permintaan.title,
        isNew: true,
      };
      saveNewQuotationToStorage(saved, true);
      updatePermintaanStatus(params.permintaan.id, "Sudah ditawarkan");
      return { ok: true, data: saved };
    } catch {
      return { ok: false, status: 0, message: "Tidak dapat terhubung ke server penawaran." };
    }
  }

  const localQuo: Quotation = {
    id: `QUO-${Date.now()}`,
    quotation_number: params.quotationNumber,
    customer_id: params.customerId || params.permintaan.customerId || "CUST-001",
    customer_name: params.customerName || "Pelanggan",
    customer_phone: params.customerPhone,
    customer_email: params.customerEmail,
    customer_address: params.customerAddress,
    quotation_date: params.quotationDate,
    valid_until: params.validUntil,
    status: "draf",
    subtotal: params.subtotal,
    discount_amount: 0,
    tax_rate: effectiveTaxRate,
    tax_amount: effectiveTaxAmount,
    total_amount: params.totalAmount,
    notes: params.notes,
    permintaan_id: params.permintaan.id,
    permintaan_title: params.permintaan.title,
    items: params.items.map((it, idx) => ({ ...it, id: `QI-${Date.now()}-${idx}` })),
    isNew: true,
    createdAt: new Date().toISOString(),
  };
  saveNewQuotationToStorage(localQuo, true);
  updatePermintaanStatus(params.permintaan.id, "Sudah ditawarkan");
  return { ok: true, data: localQuo };
}

export async function fetchPartnerQuotationsApi(
  fetchImpl: typeof fetch = fetch
): Promise<Quotation[]> {
  try {
    const res = await fetchImpl("/api/m4/v1/quotations?limit=100", {
      headers: buildQuotationAuthHeaders(),
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (!json?.success || !Array.isArray(json.data)) return [];
    return applyQuotationStorageOverlay((json.data as DbQuotationRow[]).map(mapDatabaseRowToQuotation));
  } catch {
    return [];
  }
}

export async function fetchPartnerQuotationDetailApi(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<Quotation | null> {
  if (!id) return null;
  try {
    const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(id)}`, {
      headers: buildQuotationAuthHeaders(),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json.data) return null;
    return applyQuotationStorageOverlay([mapDatabaseRowToQuotation(json.data as DbQuotationRow)])[0] || null;
  } catch {
    return null;
  }
}
