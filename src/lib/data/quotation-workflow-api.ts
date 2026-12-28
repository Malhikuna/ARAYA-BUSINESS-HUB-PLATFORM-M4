import { PermintaanItem } from "@/types/permintaan";
import { ProductItem } from "@/types/product";
import { DbQuotationRow, Quotation, QuotationFormItem } from "@/types/quotation";
import {
  applyQuotationStorageOverlay,
  mapDatabaseRowToQuotation,
  saveNewQuotationToStorage,
} from "@/lib/data/mock-quotations";
import {
  getStoredPermintaan,
  hasCachedDbPermintaan,
  updatePermintaanStatus,
} from "@/lib/data/mock-permintaan";
import { isServiceRequestApiId } from "@/lib/data/service-requests-mappers";
import { fetchAllPaginatedPages } from "@/lib/pagination-helpers";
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
  downloadQuotationPdfFromApi,
  extractQuotationApiError,
  sendQuotationViaWhatsAppApi,
  updateQuotationViaApi,
  type QuotationActionResult,
} from "@/lib/data/quotation-workflow-mutations";

export {
  approveQuotationByPartnerApi,
  buildCustomerApprovalWhatsAppUrl,
  calculateLinePpnRupiah,
  DEFAULT_QUOTATION_PPN_RATE,
  downloadQuotationPdfFromApi,
  extractQuotationApiError,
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

export type FetchServiceRequestPrefillResult =
  | { ok: true; item: PermintaanItem }
  | { ok: false; status: number; message: string };

export async function fetchServiceRequestPrefillResult(
  requestId: string,
  fetchImpl: typeof fetch = fetch
): Promise<FetchServiceRequestPrefillResult> {
  const trimmed = requestId.trim();
  if (!trimmed) return { ok: false, status: 404, message: "Permintaan tidak ditemukan." };

  if (isServiceRequestApiId(trimmed)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/service-requests/${encodeURIComponent(trimmed)}`, {
        headers: buildQuotationAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        return {
          ok: true,
          item: mapServiceRequestRowToPrefill(json.data as ApiServiceRequestPrefillRow),
        };
      }
      const apiMsg = extractQuotationApiError(
        json,
        res.status === 403
          ? "Anda tidak memiliki izin untuk membuat penawaran dari permintaan milik partner lain."
          : "Data permintaan jasa tidak ditemukan."
      );
      if (res.status === 403 || res.status === 404) {
        return { ok: false, status: res.status, message: apiMsg };
      }
    } catch {
      /* fallback ke cache lokal bila tersedia */
    }
  }

  if (hasCachedDbPermintaan() || !isServiceRequestApiId(trimmed)) {
    const local =
      getStoredPermintaan().find(
        (p) =>
          p.id.toLowerCase() === trimmed.toLowerCase() ||
          (p.displayCode || "").toLowerCase() === trimmed.toLowerCase()
      ) || null;
    if (local) return { ok: true, item: local };
  }
  return { ok: false, status: 404, message: "Data permintaan jasa tidak ditemukan." };
}

export async function fetchServiceRequestPrefill(
  requestId: string,
  fetchImpl: typeof fetch = fetch
): Promise<PermintaanItem | null> {
  const res = await fetchServiceRequestPrefillResult(requestId, fetchImpl);
  return res.ok ? res.item : null;
}

interface ActiveServiceApiRow {
  id: string;
  sku: string;
  name: string;
  type: string;
  price: string | number;
  description?: string | null;
  is_active?: boolean;
  unit?: string;
  created_at?: string;
}

export async function fetchPartnerActiveServices(
  fetchImpl: typeof fetch = fetch
): Promise<ProductItem[]> {
  try {
    const result = await fetchAllPaginatedPages<ActiveServiceApiRow>({
      baseUrl: "/api/m4/v1/products?type=SERVICE&is_active=true",
      headers: buildQuotationAuthHeaders(),
      fetchImpl,
      fallbackError: "Gagal memuat daftar jasa aktif.",
    });
    if (!result.ok) return [];
    const mapped: ProductItem[] = result.rows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      category: row.type === "PRODUCT" ? "Produk" : "Jasa",
      price: typeof row.price === "string" ? row.price : Number(row.price).toFixed(2),
      description: row.description || "",
      status: row.is_active !== false ? "Aktif" : "Nonaktif",
      unit: row.unit || "Paket",
      createdAt: row.created_at || new Date().toISOString(),
    }));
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
  const canCallApi =
    (isUuid(params.permintaan.id) || isUuid(params.customerId)) &&
    params.items.every((it) => isUuid(it.product_service_id));

  if (!canCallApi) {
    return {
      ok: false,
      status: 422,
      message:
        "Data permintaan, pelanggan, atau layanan jasa belum tersinkron dengan server (ID tidak valid). Muat ulang halaman lalu coba lagi.",
    };
  }

  const body = {
    ...(isUuid(params.permintaan.id) ? { service_request_id: params.permintaan.id } : {}),
    ...(isUuid(params.customerId) ? { customer_id: params.customerId } : {}),
    quotation_date: params.quotationDate,
    valid_until: params.validUntil.trim() || null,
    status: "draf" as const,
    notes: params.notes.trim() || undefined,
    items: params.items.map((it) => ({
      product_service_id: it.product_service_id,
      description: it.description ? `${it.name} — ${it.description}` : it.name,
      quantity: it.quantity,
      unit_price: it.unit_price,
      discount_amount: 0,
      tax_rate: 0,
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
        message: extractQuotationApiError(json, "Gagal menyimpan draf penawaran ke server."),
      };
    }

    const mapped = mapDatabaseRowToQuotation(json.data as DbQuotationRow);
    const saved: Quotation = {
      ...mapped,
      tax_rate: 0,
      service_request_id:
        mapped.service_request_id || (isUuid(params.permintaan.id) ? params.permintaan.id : undefined),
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

export type FetchPartnerQuotationsResult =
  | { ok: true; items: Quotation[] }
  | { ok: false; status: number; message: string };

export async function fetchPartnerQuotationsResultApi(
  fetchImpl: typeof fetch = fetch
): Promise<FetchPartnerQuotationsResult> {
  try {
    const result = await fetchAllPaginatedPages<DbQuotationRow>({
      baseUrl: "/api/m4/v1/quotations",
      headers: buildQuotationAuthHeaders(),
      fetchImpl,
      fallbackError: "Format respons API penawaran tidak valid.",
    });
    if (!result.ok) {
      const fallback =
        result.status === 401
          ? "Sesi autentikasi tidak valid atau telah berakhir. Silakan login ulang."
          : result.status === 403
          ? "Anda tidak memiliki izin untuk memuat daftar penawaran."
          : `Gagal memuat daftar penawaran (HTTP ${result.status}).`;
      return { ok: false, status: result.status, message: extractQuotationApiError(result.json, fallback) };
    }
    return {
      ok: true,
      items: applyQuotationStorageOverlay(result.rows.map(mapDatabaseRowToQuotation)),
    };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server API penawaran." };
  }
}

export async function fetchPartnerQuotationsApi(
  fetchImpl: typeof fetch = fetch
): Promise<Quotation[]> {
  const result = await fetchPartnerQuotationsResultApi(fetchImpl);
  return result.ok ? result.items : [];
}

export type FetchPartnerQuotationDetailResult =
  | { ok: true; item: Quotation }
  | { ok: false; status: number; message: string };

export async function fetchPartnerQuotationDetailResultApi(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<FetchPartnerQuotationDetailResult> {
  if (!id) return { ok: false, status: 404, message: "Data penawaran tidak ditemukan." };
  try {
    const res = await fetchImpl(`/api/m4/v1/quotations/${encodeURIComponent(id)}`, {
      headers: buildQuotationAuthHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json.data) {
      const mapped = applyQuotationStorageOverlay([
        mapDatabaseRowToQuotation(json.data as DbQuotationRow),
      ])[0];
      if (mapped) return { ok: true, item: mapped };
    }
    const apiMsg = extractQuotationApiError(
      json,
      res.status === 403
        ? "Anda tidak memiliki izin untuk mengakses penawaran milik partner lain."
        : "Data penawaran tidak ditemukan."
    );
    return { ok: false, status: res.status, message: apiMsg };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server penawaran." };
  }
}

export async function fetchPartnerQuotationDetailApi(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<Quotation | null> {
  const result = await fetchPartnerQuotationDetailResultApi(id, fetchImpl);
  return result.ok ? result.item : null;
}
