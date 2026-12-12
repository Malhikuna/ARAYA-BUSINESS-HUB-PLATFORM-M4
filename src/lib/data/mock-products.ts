import { ProductItem, BusinessMode } from "@/types/product";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";
import {
  resolveCatalogBearerHeader,
  mapDbRowToProductItem,
  syncProductsFromDatabase,
  fetchProductByIdFromDatabase,
  getProductsDbSynced,
  getServerProductsDbSynced,
  type DbProductRow,
  type ProductMutationResult,
  type ResolveCatalogAuthOptions,
} from "@/lib/data/mock-products-api";
import {
  saveNewProductToStorage,
  saveUpdatedProductToStorage,
  deleteProductFromStorage,
} from "@/lib/data/mock-products-mutations";

export {
  resolveCatalogBearerHeader,
  mapDbRowToProductItem,
  syncProductsFromDatabase,
  fetchProductByIdFromDatabase,
  getProductsDbSynced,
  getServerProductsDbSynced,
  saveNewProductToStorage,
  saveUpdatedProductToStorage,
  deleteProductFromStorage,
  type DbProductRow,
  type ProductMutationResult,
  type ResolveCatalogAuthOptions,
};

export const initialProducts: ProductItem[] = [
  { id: "ITEM-001", partnerId: SEEDED_PARTNER_JASA_ID, sku: "SRV-202611-8209", name: "Jasa Service Komputer", category: "Jasa", price: "300000.00", description: "Service komputer sampai bersih", status: "Aktif", unit: "Paket", createdAt: "2026-11-18T17:18:36.520Z" },
  { id: "ITEM-002", partnerId: SEEDED_PARTNER_JASA_ID, sku: "SRV-WEB-004", name: "Jasa Pembuatan Website Korporat", category: "Jasa", price: "3200000.00", description: "Pengembangan website profil perusahaan responsif dengan optimasi SEO dan panel CMS.", status: "Aktif", unit: "Paket", createdAt: "2026-11-09T09:00:00.000Z" },
  { id: "ITEM-003", partnerId: SEEDED_PARTNER_JASA_ID, sku: "SRV-AUDT-003", name: "Jasa Audit Sistem & Keamanan IT", category: "Jasa", price: "4500000.00", description: "Evaluasi keamanan jaringan, penetration testing aplikasi, dan tata kelola infrastruktur IT.", status: "Aktif", unit: "Paket", createdAt: "2026-11-08T09:00:00.000Z" },
  { id: "ITEM-004", partnerId: SEEDED_PARTNER_JASA_ID, sku: "SRV-DSGN-002", name: "Jasa Desain Logo", category: "Jasa", price: "750000.00", description: "Pembuatan konsep identitas visual dan panduan warna brand perusahaan.", status: "Aktif", unit: "Paket", createdAt: "2026-11-06T18:29:06.640Z" },
  { id: "ITEM-005", partnerId: SEEDED_PARTNER_JASA_ID, sku: "SRV-CONS-001", name: "Paket Konsultasi Bisnis", category: "Jasa", price: "1500000.00", description: "Sesi evaluasi strategi usaha dan pendampingan manajemen keuangan per jam.", status: "Nonaktif", unit: "Jam", createdAt: "2026-11-06T18:29:06.627Z" },
  { id: "ITEM-006", partnerId: SEEDED_PARTNER_PRODUK_ID, sku: "PRD-RTR-005", name: "Router Gigabit Dual-WAN", category: "Produk", price: "3150000.00", description: "Perangkat manajemen jaringan kantor dengan fitur load balancing dan proteksi firewall.", status: "Aktif", stock: 5, unit: "Unit", createdAt: "2026-11-10T10:00:00.000Z" },
  { id: "ITEM-007", partnerId: SEEDED_PARTNER_PRODUK_ID, sku: "PRD-PRN-004", name: "Printer LaserJet Multifungsi", category: "Produk", price: "5400000.00", description: "Printer laser jaringan untuk cetak, pindai, dan salin dokumen operasional berkecepatan tinggi.", status: "Aktif", stock: 8, unit: "Unit", createdAt: "2026-11-09T10:00:00.000Z" },
  { id: "ITEM-008", partnerId: SEEDED_PARTNER_PRODUK_ID, sku: "PRD-MON-003", name: "Monitor IPS 27 Inci 4K", category: "Produk", price: "4250000.00", description: "Layar monitor resolusi Ultra HD 4K dengan akurasi warna sRGB 99% untuk desain dan kantor.", status: "Aktif", stock: 12, unit: "Unit", createdAt: "2026-11-08T10:00:00.000Z" },
  { id: "ITEM-009", partnerId: SEEDED_PARTNER_PRODUK_ID, sku: "PRD-SRV-002", name: "Server Rack Mount 1U", category: "Produk", price: "16500000.00", description: "Unit rak server enterprise untuk penyimpanan database internal perusahaan.", status: "Aktif", stock: 4, unit: "Unit", createdAt: "2026-11-07T17:16:23.085Z" },
  { id: "ITEM-010", partnerId: SEEDED_PARTNER_PRODUK_ID, sku: "PRD-LPT-001", name: "Laptop Kantor 14 Inci", category: "Produk", price: "8900000.00", description: "Perangkat kerja Intel Core i5, RAM 16 GB, SSD 512 GB dengan garansi resmi.", status: "Aktif", stock: 15, unit: "Unit", createdAt: "2026-11-07T17:16:23.070Z" },
];

export function subscribeProductStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("araya-product-storage-update", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("araya-product-storage-update", callback);
  };
}

export const getStoredProducts = () =>
  typeof window === "undefined" ? "[]" : sessionStorage.getItem("araya_added_products") || "[]";
export const getServerStoredProducts = () => "[]";

export const getStoredUpdatedProducts = () =>
  typeof window === "undefined" ? "{}" : sessionStorage.getItem("araya_updated_products") || "{}";
export const getServerStoredUpdatedProducts = () => "{}";

export const getStoredDeletedProducts = () =>
  typeof window === "undefined" ? "[]" : sessionStorage.getItem("araya_deleted_products") || "[]";
export const getServerStoredDeletedProducts = () => "[]";

export function getStoredBusinessMode(): BusinessMode {
  if (typeof window === "undefined") return "Semua";
  const stored = localStorage.getItem("araya_business_mode");
  if (stored === "Produk" || stored === "Jasa" || stored === "Semua") return stored;
  return "Semua";
}
export const getServerStoredBusinessMode = (): BusinessMode => "Semua";

export function saveBusinessModeToStorage(mode: BusinessMode): void {
  try {
    localStorage.setItem("araya_business_mode", mode);
    window.dispatchEvent(new Event("araya-product-storage-update"));
  } catch { /* ignore */ }
}

export function findProductById(id: string): ProductItem | null {
  if (!id) return null;
  if (typeof window !== "undefined") {
    try {
      const deletedRaw = sessionStorage.getItem("araya_deleted_products");
      if (deletedRaw && (JSON.parse(deletedRaw) as string[]).includes(id)) return null;
    } catch { /* ignore */ }
    try {
      const updatedRaw = sessionStorage.getItem("araya_updated_products");
      if (updatedRaw) {
        const updatedMap: Record<string, ProductItem> = JSON.parse(updatedRaw);
        if (updatedMap[id]) return updatedMap[id];
      }
    } catch { /* ignore */ }
    try {
      const addedRaw = sessionStorage.getItem("araya_added_products");
      if (addedRaw) {
        const found = (JSON.parse(addedRaw) as ProductItem[]).find((item) => item.id === id);
        if (found) return found;
      }
    } catch { /* ignore */ }
  }
  return initialProducts.find((item) => item.id === id) || null;
}
