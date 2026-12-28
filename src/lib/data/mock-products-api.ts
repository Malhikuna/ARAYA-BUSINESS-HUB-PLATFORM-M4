import { ProductItem } from "@/types/product";
import {
  buildClientAuthHeaders,
  resolveClientBearerHeader,
  type ResolveClientAuthOptions,
} from "@/lib/auth/client-auth-header";
import { fetchAllPaginatedPages } from "@/lib/pagination-helpers";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PRODUCTS_DB_SYNCED_KEY = "araya_products_db_synced";

export const getProductsDbSynced = () =>
  typeof window === "undefined" ? "false" : sessionStorage.getItem(PRODUCTS_DB_SYNCED_KEY) || "false";
export const getServerProductsDbSynced = () => "false";

export interface DbProductRow {
  id: string;
  partner_id?: string | null;
  sku: string;
  name: string;
  type: string;
  price: string | number;
  description?: string | null;
  is_active?: boolean;
  unit?: string;
  stock?: number;
  created_at?: string;
}

export interface ProductMutationResult {
  ok: boolean;
  item?: ProductItem;
  status?: number;
  code?: string;
  message?: string;
  fields?: Record<string, string>;
}

export type ResolveCatalogAuthOptions = ResolveClientAuthOptions;

export const resolveCatalogBearerHeader = resolveClientBearerHeader;

export const buildProductAuthHeaders = buildClientAuthHeaders;

export function mapDbRowToProductItem(row: DbProductRow): ProductItem {
  return {
    id: row.id,
    partnerId:
      row.partner_id ||
      (row.type === "PRODUCT" ? SEEDED_PARTNER_PRODUK_ID : SEEDED_PARTNER_JASA_ID),
    sku: row.sku,
    name: row.name,
    category: row.type === "PRODUCT" ? "Produk" : "Jasa",
    price: typeof row.price === "string" ? row.price : Number(row.price).toFixed(2),
    description: row.description || "",
    status: row.is_active !== false ? "Aktif" : "Nonaktif",
    stock: row.stock ?? (row.type === "PRODUCT" ? 0 : undefined),
    unit: row.unit || (row.type === "PRODUCT" ? "Unit" : "Paket"),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export function extractProductApiError(
  json: unknown,
  fallback: string
): { code: string; message: string; fields?: Record<string, string> } {
  if (!json || typeof json !== "object") return { code: "API_ERROR", message: fallback };
  const record = json as {
    error?: { code?: unknown; message?: unknown; fields?: Record<string, unknown> };
    message?: unknown;
  };
  const code = typeof record.error?.code === "string" ? record.error.code : "API_ERROR";
  const baseMessage =
    typeof record.error?.message === "string" && record.error.message.trim()
      ? record.error.message.trim()
      : typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : fallback;

  const fields: Record<string, string> = {};
  if (record.error?.fields && typeof record.error.fields === "object") {
    for (const [k, v] of Object.entries(record.error.fields)) {
      if (typeof v === "string" && v.trim()) fields[k] = v.trim();
    }
  }
  const firstField = Object.values(fields)[0];
  const message =
    firstField && !baseMessage.includes(firstField) ? `${baseMessage} (${firstField})` : baseMessage;
  return { code, message, ...(Object.keys(fields).length > 0 ? { fields } : {}) };
}

export async function syncProductsFromDatabase(
  fetchImpl: typeof fetch = fetch
): Promise<ProductItem[]> {
  if (typeof window === "undefined" && fetchImpl === fetch) return [];
  try {
    const result = await fetchAllPaginatedPages<DbProductRow>({
      baseUrl: "/api/m4/v1/products",
      headers: buildProductAuthHeaders(),
      fetchImpl,
      fallbackError: "Gagal memuat daftar item katalog.",
    });
    if (!result.ok) return [];

    const dbItems = result.rows.map(mapDbRowToProductItem);
    const merged = dbItems.sort((a, b) => {
      const timeA = Number.isFinite(a.createdAt ? new Date(a.createdAt).getTime() : 0)
        ? new Date(a.createdAt || 0).getTime()
        : 0;
      const timeB = Number.isFinite(b.createdAt ? new Date(b.createdAt).getTime() : 0)
        ? new Date(b.createdAt || 0).getTime()
        : 0;
      return timeB - timeA;
    });

    if (typeof window !== "undefined") {
      sessionStorage.setItem("araya_added_products", JSON.stringify(merged));
      sessionStorage.setItem(PRODUCTS_DB_SYNCED_KEY, "true");
      sessionStorage.removeItem("araya_updated_products");
      sessionStorage.removeItem("araya_deleted_products");
      window.dispatchEvent(new Event("araya-product-storage-update"));
    }
    return merged;
  } catch {
    return [];
  }
}

export async function fetchProductByIdFromDatabase(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; item: ProductItem } | { ok: false; status: number; message: string }> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, status: 404, message: "Item katalog tidak ditemukan." };
  }
  try {
    const res = await fetchImpl(`/api/m4/v1/products/${encodeURIComponent(id)}`, {
      headers: buildProductAuthHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json.data) {
      const err = extractProductApiError(json, `Gagal memuat detail item katalog (HTTP ${res.status}).`);
      return { ok: false, status: res.status, message: err.message };
    }
    return { ok: true, item: mapDbRowToProductItem(json.data as DbProductRow) };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server katalog." };
  }
}
