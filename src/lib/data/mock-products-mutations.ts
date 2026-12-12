import { ProductItem } from "@/types/product";
import {
  buildProductAuthHeaders,
  extractProductApiError,
  mapDbRowToProductItem,
  type DbProductRow,
  type ProductMutationResult,
} from "@/lib/data/mock-products-api";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveNewProductToStorage(
  newItem: ProductItem,
  fetchImpl: typeof fetch = fetch
): Promise<ProductMutationResult> {
  // PRD v4.2 Bab 4.2 #1 & NFR-04: SKU dibuat otomatis oleh BE (PRD-/SRV-) dan harga dikirim sebagai string desimal
  const payload = {
    ...(newItem.partnerId ? { partner_id: newItem.partnerId } : {}),
    name: newItem.name,
    description: newItem.description,
    type: newItem.category === "Produk" ? "PRODUCT" : "SERVICE",
    price: newItem.price,
    unit: newItem.unit || (newItem.category === "Produk" ? "Unit" : "Paket"),
    stock: newItem.category === "Produk" ? (newItem.stock || 0) : 0,
    is_active: newItem.status === "Aktif",
  };

  try {
    const res = await fetchImpl("/api/m4/v1/products", {
      method: "POST",
      headers: buildProductAuthHeaders(true),
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json.data) {
      const err = extractProductApiError(json, `Gagal menyimpan item katalog (HTTP ${res.status}).`);
      return { ok: false, status: res.status, ...err };
    }

    const savedItem = mapDbRowToProductItem(json.data as DbProductRow);
    if (typeof window !== "undefined") {
      try {
        const existing: ProductItem[] = JSON.parse(sessionStorage.getItem("araya_added_products") || "[]");
        const nextList = [savedItem, ...existing.filter((p) => p.id !== savedItem.id)];
        sessionStorage.setItem("araya_added_products", JSON.stringify(nextList));
        sessionStorage.setItem("araya_product_toast", "created");
        sessionStorage.setItem("araya_product_toast_name", savedItem.name);
        sessionStorage.setItem("araya_product_toast_category", savedItem.category);
        window.dispatchEvent(new Event("araya-product-storage-update"));
      } catch { /* ignore storage errors */ }
    }
    return { ok: true, item: savedItem };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "Gagal terhubung ke server. Pastikan server aplikasi dan database aktif lalu coba lagi.",
    };
  }
}

export async function saveUpdatedProductToStorage(
  updatedItem: ProductItem,
  fetchImpl: typeof fetch = fetch
): Promise<ProductMutationResult> {
  let finalItem = updatedItem;

  if (UUID_REGEX.test(updatedItem.id)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/products/${encodeURIComponent(updatedItem.id)}`, {
        method: "PUT",
        headers: buildProductAuthHeaders(true),
        body: JSON.stringify({
          name: updatedItem.name,
          description: updatedItem.description,
          type: updatedItem.category === "Produk" ? "PRODUCT" : "SERVICE",
          price: updatedItem.price,
          unit: updatedItem.unit,
          stock: updatedItem.category === "Produk" ? (updatedItem.stock ?? 0) : 0,
          is_active: updatedItem.status === "Aktif",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) {
        const err = extractProductApiError(json, `Gagal memperbarui item katalog (HTTP ${res.status}).`);
        return { ok: false, status: res.status, ...err };
      }
      finalItem = mapDbRowToProductItem(json.data as DbProductRow);
    } catch {
      return {
        ok: false,
        status: 0,
        code: "NETWORK_ERROR",
        message: "Gagal terhubung ke server. Perubahan belum tersimpan.",
      };
    }
  }

  if (typeof window !== "undefined") {
    try {
      const updatesMap: Record<string, ProductItem> = JSON.parse(
        sessionStorage.getItem("araya_updated_products") || "{}"
      );
      updatesMap[finalItem.id] = finalItem;
      sessionStorage.setItem("araya_updated_products", JSON.stringify(updatesMap));

      const rawAdded = sessionStorage.getItem("araya_added_products");
      if (rawAdded) {
        const addedList: ProductItem[] = JSON.parse(rawAdded);
        sessionStorage.setItem(
          "araya_added_products",
          JSON.stringify(addedList.map((p) => (p.id === finalItem.id ? finalItem : p)))
        );
      }
      sessionStorage.setItem("araya_product_toast", "updated");
      sessionStorage.setItem("araya_product_toast_name", finalItem.name);
      window.dispatchEvent(new Event("araya-product-storage-update"));
    } catch { /* ignore storage errors */ }
  }
  return { ok: true, item: finalItem };
}

export async function deleteProductFromStorage(
  targetId: string,
  fetchImpl: typeof fetch = fetch
): Promise<ProductMutationResult> {
  if (UUID_REGEX.test(targetId)) {
    try {
      const res = await fetchImpl(`/api/m4/v1/products/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
        headers: buildProductAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const err = extractProductApiError(json, `Gagal menghapus item katalog (HTTP ${res.status}).`);
        const message =
          err.code === "CANNOT_DELETE_PRODUCT"
            ? "Produk/jasa tidak dapat dihapus karena sudah tercatat dalam riwayat transaksi. Ubah status item menjadi Nonaktif melalui tombol Ubah jika tidak ingin ditampilkan lagi."
            : err.message;
        return { ok: false, status: res.status, code: err.code, message };
      }
    } catch {
      return {
        ok: false,
        status: 0,
        code: "NETWORK_ERROR",
        message: "Gagal terhubung ke server. Item belum dihapus.",
      };
    }
  }

  if (typeof window !== "undefined") {
    try {
      const deletedList: string[] = JSON.parse(sessionStorage.getItem("araya_deleted_products") || "[]");
      if (!deletedList.includes(targetId)) {
        sessionStorage.setItem("araya_deleted_products", JSON.stringify([...deletedList, targetId]));
      }
      const rawAdded = sessionStorage.getItem("araya_added_products");
      if (rawAdded) {
        const addedList: ProductItem[] = JSON.parse(rawAdded);
        sessionStorage.setItem(
          "araya_added_products",
          JSON.stringify(addedList.filter((p) => p.id !== targetId))
        );
      }
      window.dispatchEvent(new Event("araya-product-storage-update"));
    } catch { /* ignore storage errors */ }
  }
  return { ok: true };
}
