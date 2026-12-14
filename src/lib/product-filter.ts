import { ProductItem, BusinessMode } from "@/types/product";
import { ProductMetrics } from "@/components/produk/ProductMetricCards";
import {
  AppUserRole,
  PartnerTipeUsaha,
  resolveEffectiveRole,
} from "@/lib/auth/navigation-access";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";

/**
 * Menentukan mode tampilan katalog berdasarkan role & tipe usaha aktif (BR-02, TB-06).
 * Partner Produk/Jasa selalu dikunci ke tipe usahanya; Admin dapat memilih mode tampilan.
 */
export function resolveCatalogBusinessMode(
  activeRole: AppUserRole,
  tipeUsaha?: PartnerTipeUsaha | null,
  adminMode: BusinessMode = "Semua"
): BusinessMode {
  const effectiveRole = resolveEffectiveRole(activeRole, tipeUsaha);
  if (effectiveRole === "PARTNER_PRODUCT") return "Produk";
  if (effectiveRole === "PARTNER_SERVICE") return "Jasa";
  return adminMode;
}

export interface ProductFilterOptions {
  businessMode: BusinessMode;
  searchTerm: string;
  selectedCategory: string;
  selectedStatus: string;
  selectedStock: string;
  selectedUnit: string;
  selectedPrice: string;
  selectedPartnerId?: string;
  nowMs?: number;
}

/**
 * Memfilter dan mengurutkan data produk & jasa berdasarkan parameter toolbar katalog.
 */
export function filterAndSortProducts(
  products: ProductItem[],
  options: ProductFilterOptions
): ProductItem[] {
  const {
    businessMode,
    searchTerm,
    selectedCategory,
    selectedStatus,
    selectedStock,
    selectedUnit,
    selectedPrice,
    selectedPartnerId,
    nowMs,
  } = options;
  const effectiveNow = typeof nowMs === "number" ? nowMs : 0;
  const query = searchTerm.trim().toLowerCase();
  const isServiceContext = businessMode === "Jasa" || (businessMode === "Semua" && selectedCategory === "Jasa");

  const matched = products.filter((item) => {
    if (businessMode === "Produk" && item.category !== "Produk") return false;
    if (businessMode === "Jasa" && item.category !== "Jasa") return false;

    if (selectedPartnerId && selectedPartnerId !== "Semua partner") {
      const effectiveItemPartner = (
        item.partnerId ||
        (item.category === "Jasa" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID)
      ).toLowerCase();
      if (effectiveItemPartner !== selectedPartnerId.toLowerCase()) return false;
    }

    const matchSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      (!isServiceContext && item.category === "Produk" && item.sku.toLowerCase().includes(query)) ||
      item.description.toLowerCase().includes(query);
    if (!matchSearch) return false;

    const matchCategory =
      businessMode !== "Semua" ? true : selectedCategory === "Semua kategori" || item.category === selectedCategory;
    if (!matchCategory) return false;

    const matchStatus = selectedStatus === "Semua status" || item.status === selectedStatus;
    if (!matchStatus) return false;

    // Filter ketersediaan stok untuk Produk
    if (!isServiceContext && selectedStock !== "Semua stok") {
      if (item.category === "Produk") {
        const stock = item.stock ?? 0;
        if (selectedStock === "Tersedia (≥ 10)" && stock < 10) return false;
        if (selectedStock === "Stok menipis (≤ 5)" && (stock <= 0 || stock > 5)) return false;
        if (selectedStock === "Stok habis (0)" && stock !== 0) return false;
      } else if (
        selectedStock === "Tersedia (≥ 10)" ||
        selectedStock === "Stok menipis (≤ 5)" ||
        selectedStock === "Stok habis (0)"
      ) {
        return false;
      }
    }

    // Filter satuan penagihan untuk Jasa
    if (isServiceContext && selectedUnit !== "Semua satuan") {
      const itemUnit = (item.unit || "").toLowerCase();
      const target = selectedUnit.replace(/^per\s+/i, "").toLowerCase();
      if (!itemUnit.includes(target)) return false;
    }

    return true;
  });

  return [...matched].sort((a, b) => {
    // Opsi B: item Aktif dan item Nonaktif baru (<= 24 jam) tetap di atas; Nonaktif lama turun ke bawah
    const aInTopGroup = a.status === "Aktif" || isRecentProductItem(a.createdAt, effectiveNow);
    const bInTopGroup = b.status === "Aktif" || isRecentProductItem(b.createdAt, effectiveNow);
    if (aInTopGroup && !bInTopGroup) return -1;
    if (!aInTopGroup && bInTopGroup) return 1;

    // Jika urutan harga dipilih secara eksplisit
    if (selectedPrice === "Harga: Terendah") {
      return (parseFloat(a.price) || 0) - (parseFloat(b.price) || 0);
    }
    if (selectedPrice === "Harga: Tertinggi") {
      return (parseFloat(b.price) || 0) - (parseFloat(a.price) || 0);
    }

    // Pastikan item yang baru ditambahkan (createdAt terbaru) selalu berada di paling atas dengan guard NaN
    const rawTimeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const rawTimeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    const timeA = Number.isFinite(rawTimeA) ? rawTimeA : 0;
    const timeB = Number.isFinite(rawTimeB) ? rawTimeB : 0;
    if (timeA !== timeB) {
      return timeB - timeA;
    }

    return 0;
  });
}

/**
 * Menghitung ringkasan metrik 4 card statistik katalog produk dan jasa.
 */
export const RECENT_PRODUCT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MAX_FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Menentukan apakah item katalog termasuk item baru (dibuat dalam 24 jam terakhir),
 * dengan toleransi selisih jam server/DB hingga 5 menit di depan jam browser.
 */
export function isRecentProductItem(
  createdAt: string | undefined,
  nowMs: number
): boolean {
  if (nowMs <= 0 || !createdAt) return false;
  const createdTime = new Date(createdAt).getTime();
  if (!Number.isFinite(createdTime)) return false;
  const ageMs = nowMs - createdTime;
  return ageMs >= -MAX_FUTURE_CLOCK_SKEW_MS && ageMs < RECENT_PRODUCT_WINDOW_MS;
}

export function computeProductMetrics(
  products: ProductItem[],
  recentSavedProducts: ProductItem[]
): ProductMetrics {
  const physicalItems = products.filter((p) => p.category === "Produk");
  const serviceItems = products.filter((p) => p.category === "Jasa");
  const totalWarehouseUnits = physicalItems.reduce((acc, p) => acc + (p.stock ?? 0), 0);
  const lowStockCount = physicalItems.filter((p) => (p.stock ?? 0) <= 5).length;
  const serviceUnits = Array.from(
    new Set(serviceItems.map((p) => p.unit?.trim()).filter(Boolean) as string[])
  );

  return {
    totalCount: products.length,
    physicalCount: physicalItems.length,
    serviceCount: serviceItems.length,
    inactiveCount: products.filter((p) => p.status === "Nonaktif").length,
    recentTotalCount: recentSavedProducts.length,
    recentPhysicalCount: recentSavedProducts.filter((p) => p.category === "Produk").length,
    recentServiceCount: recentSavedProducts.filter((p) => p.category === "Jasa").length,
    totalWarehouseUnits,
    lowStockCount,
    serviceUnits,
  };
}

