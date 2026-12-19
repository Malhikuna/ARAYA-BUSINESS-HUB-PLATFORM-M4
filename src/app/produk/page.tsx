"use client";

import React, { useState, useMemo, useEffect, useCallback, useSyncExternalStore } from "react";
import {
  initialProducts,
  subscribeProductStorage,
  getStoredProducts,
  getServerStoredProducts,
  getStoredUpdatedProducts,
  getServerStoredUpdatedProducts,
  getStoredDeletedProducts,
  getServerStoredDeletedProducts,
  deleteProductFromStorage,
  getStoredBusinessMode,
  getServerStoredBusinessMode,
  getProductsDbSynced,
  getServerProductsDbSynced,
  saveBusinessModeToStorage,
  syncProductsFromDatabase,
} from "@/lib/data/mock-products";
import { ProductItem, BusinessMode } from "@/types/product";
import { downloadProductReportPdf } from "@/lib/export-product-pdf";
import {
  filterAndSortProducts,
  computeProductMetrics,
  isRecentProductItem,
  resolveCatalogBusinessMode,
} from "@/lib/product-filter";
import { formatTanggalWaktu } from "@/lib/format";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ToastNotification, ToastStatus, ToastVariant } from "@/components/common/ToastNotification";
import { ProductTableCard } from "@/components/produk/ProductTableCard";
import { ProductPageHeader } from "@/components/produk/ProductPageHeader";
import { ProductDeleteModal } from "@/components/produk/ProductDeleteModal";
import { ProductExportPdfModal } from "@/components/produk/ProductExportPdfModal";
import { useDevRole } from "@/lib/auth/dev-role";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";

const ITEMS_PER_PAGE = 10;
let cachedProductClock = 0;

function subscribeToProductClock(callback: () => void) {
  const syncClock = () => {
    cachedProductClock = Date.now();
    callback();
  };
  cachedProductClock = Date.now();
  queueMicrotask(syncClock);
  window.addEventListener("araya-product-storage-update", syncClock);
  const interval = setInterval(syncClock, 60000);
  return () => {
    clearInterval(interval);
    window.removeEventListener("araya-product-storage-update", syncClock);
  };
}

function getProductClockSnapshot(): number {
  if (cachedProductClock === 0 && typeof window !== "undefined") cachedProductClock = Date.now();
  return cachedProductClock;
}

const getServerProductClockSnapshot = () => 0;

export default function ProdukPage() {
  const currentTime = useSyncExternalStore(subscribeToProductClock, getProductClockSnapshot, getServerProductClockSnapshot);
  const rawSavedProducts = useSyncExternalStore(subscribeProductStorage, getStoredProducts, getServerStoredProducts);
  const rawUpdatedProducts = useSyncExternalStore(subscribeProductStorage, getStoredUpdatedProducts, getServerStoredUpdatedProducts);
  const rawDeletedProducts = useSyncExternalStore(subscribeProductStorage, getStoredDeletedProducts, getServerStoredDeletedProducts);
  const rawDbSynced = useSyncExternalStore(subscribeProductStorage, getProductsDbSynced, getServerProductsDbSynced);
  const storedBusinessMode = useSyncExternalStore(subscribeProductStorage, getStoredBusinessMode, getServerStoredBusinessMode);
  const { isDev, activeRole, activePartnerId: sessionPartnerId, tipeUsaha } = useDevRole();
  const businessMode = resolveCatalogBusinessMode(activeRole, tipeUsaha, storedBusinessMode);
  const activePartnerId = sessionPartnerId ?? undefined;

  const savedProducts = useMemo<ProductItem[]>(() => {
    try {
      const parsed: unknown = JSON.parse(rawSavedProducts);
      return Array.isArray(parsed) ? (parsed as ProductItem[]) : [];
    } catch {
      return [];
    }
  }, [rawSavedProducts]);
  const updatedProducts = useMemo<Record<string, ProductItem>>(() => {
    try {
      return JSON.parse(rawUpdatedProducts);
    } catch {
      return {};
    }
  }, [rawUpdatedProducts]);
  const deletedProductIds = useMemo<string[]>(() => {
    try {
      return JSON.parse(rawDeletedProducts);
    } catch {
      return [];
    }
  }, [rawDeletedProducts]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua kategori");
  const [selectedStatus, setSelectedStatus] = useState("Semua status");
  const [selectedStock, setSelectedStock] = useState("Semua stok");
  const [selectedPrice, setSelectedPrice] = useState("Semua harga");
  const [selectedPartnerId, setSelectedPartnerId] = useState("Semua partner");
  const [currentPage, setCurrentPage] = useState(1);

  const [productToDelete, setProductToDelete] = useState<ProductItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isExportPreviewOpen, setIsExportPreviewOpen] = useState(false);

  const [toastConfig, setToastConfig] = useState<{
    title: string;
    description: string;
    variant: ToastVariant;
  }>({
    title: "Jasa tersimpan",
    description: "Data sudah tersedia untuk penawaran.",
    variant: "success",
  });
  const [toastStatus, setToastStatus] = useState<ToastStatus>("hidden");

  const handleBusinessModeChange = useCallback((mode: BusinessMode) => {
    saveBusinessModeToStorage(mode);
    setCurrentPage(1);
    setSelectedCategory("Semua kategori");
    setSelectedStatus("Semua status");
    setSelectedStock("Semua stok");
    setSelectedPrice("Semua harga");
    setSelectedPartnerId("Semua partner");
    setProductToDelete(null);
    setActionError(null);
    setIsExportPreviewOpen(false);
  }, []);

  useEffect(() => {
    if (!isDev) return;
    const onRoleChange = () => {
      setCurrentPage(1);
      setSelectedCategory("Semua kategori");
      setSelectedStatus("Semua status");
      setSelectedStock("Semua stok");
      setSelectedPrice("Semua harga");
      setSelectedPartnerId("Semua partner");
      setProductToDelete(null);
      setActionError(null);
      setIsExportPreviewOpen(false);
    };
    window.addEventListener("araya-dev-role-change", onRoleChange);
    return () => window.removeEventListener("araya-dev-role-change", onRoleChange);
  }, [isDev]);

  const showToast = useCallback(
    (title: string, description: string, variant: ToastVariant = "success") => {
      setToastConfig({ title, description, variant });
      setToastStatus("visible");
      if (typeof window !== "undefined" && window.scrollY > 100) window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  // Re-sync katalog dari database setiap kali role aktif berubah (BR-03)
  useEffect(() => {
    void syncProductsFromDatabase();
  }, [activeRole]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const rawMode = (params.get("mode") || "").trim().toLowerCase();
    const isServiceHittingProduct =
      activeRole === "PARTNER_SERVICE" && (rawMode === "produk" || rawMode === "product");
    const isProductHittingService =
      activeRole === "PARTNER_PRODUCT" && (rawMode === "jasa" || rawMode === "service");
    if (!isServiceHittingProduct && !isProductHittingService) return;

    params.delete("mode");
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    window.history.replaceState(null, "", cleanUrl);
    queueMicrotask(() =>
      showToast(
        isServiceHittingProduct ? "Akses Khusus Partner Produk" : "Akses Khusus Partner Jasa",
        isServiceHittingProduct
          ? "Akun Partner Jasa hanya dapat mengelola katalog layanan jasa."
          : "Akun Partner Produk hanya dapat mengelola katalog produk barang.",
        "warning"
      )
    );
  }, [activeRole, showToast]);

  useEffect(() => {
    const consumeFlashToast = () => {
      try {
        const deniedMsg = sessionStorage.getItem("araya_access_denied_msg");
        if (deniedMsg) {
          const deniedTitle = sessionStorage.getItem("araya_access_denied_title") || "Akses Dibatasi";
          sessionStorage.removeItem("araya_access_denied_msg");
          sessionStorage.removeItem("araya_access_denied_title");
          showToast(deniedTitle, deniedMsg, "warning");
          return;
        }
        const flag = sessionStorage.getItem("araya_product_toast");
        if (!flag) return;
        const toastName = sessionStorage.getItem("araya_product_toast_name") || "Item katalog";
        const toastCategory = sessionStorage.getItem("araya_product_toast_category");
        sessionStorage.removeItem("araya_product_toast");
        sessionStorage.removeItem("araya_product_toast_name");
        sessionStorage.removeItem("araya_product_toast_category");
        if (flag === "updated") showToast("Perubahan katalog tersimpan", `Data "${toastName}" berhasil diperbarui.`);
        else if (toastCategory === "Jasa" || businessMode === "Jasa") showToast("Produk/jasa tersimpan", `Layanan "${toastName}" sudah tersedia untuk penawaran.`);
        else if (toastCategory === "Produk" || businessMode === "Produk") showToast("Produk/jasa tersimpan", `Produk "${toastName}" sudah tersedia untuk invoice dan order.`);
        else showToast("Produk/jasa tersimpan", `Data "${toastName}" telah ditambahkan ke katalog penjualan.`);
      } catch { /* ignore */ }
    };
    queueMicrotask(consumeFlashToast);
    window.addEventListener("araya-product-storage-update", consumeFlashToast);
    return () => window.removeEventListener("araya-product-storage-update", consumeFlashToast);
  }, [showToast, businessMode]);

  const handleDismissToast = useCallback(() => {
    setToastStatus("exiting");
    setTimeout(() => setToastStatus("hidden"), 320);
  }, []);

  const products = useMemo(() => {
    const hasDbSynced = rawDbSynced === "true" || savedProducts.some((p) => !p.id.startsWith("ITEM-"));
    const combined = hasDbSynced
      ? savedProducts
      : savedProducts.length > 0
        ? [...savedProducts, ...initialProducts.filter((item) => !savedProducts.some((saved) => saved.id === item.id || saved.sku === item.sku || saved.name.toLowerCase() === item.name.toLowerCase()))]
        : initialProducts;
    const afterUpdates = combined.map((item) => (updatedProducts[item.id] ? { ...item, ...updatedProducts[item.id] } : item));
    return deletedProductIds.length > 0 ? afterUpdates.filter((item) => !deletedProductIds.includes(item.id)) : afterUpdates;
  }, [rawDbSynced, savedProducts, updatedProducts, deletedProductIds]);

  const roleScopedProducts = useMemo(() => {
    return products.filter((item) => {
      if (businessMode === "Produk" && item.category !== "Produk") return false;
      if (businessMode === "Jasa" && item.category !== "Jasa") return false;
      if (activePartnerId) {
        const itemPartner = (
          item.partnerId ||
          (item.category === "Jasa" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID)
        ).toLowerCase();
        if (itemPartner !== activePartnerId.toLowerCase()) return false;
      }
      return true;
    });
  }, [products, businessMode, activePartnerId]);

  const recentSavedProducts = useMemo(() => {
    if (currentTime === 0) return [];
    return roleScopedProducts.filter((item) => isRecentProductItem(item.createdAt, currentTime));
  }, [roleScopedProducts, currentTime]);

  const metrics = useMemo(() => computeProductMetrics(roleScopedProducts, recentSavedProducts), [roleScopedProducts, recentSavedProducts]);

  const filteredProducts = useMemo(() => {
    return filterAndSortProducts(products, {
      businessMode,
      searchTerm,
      selectedCategory,
      selectedStatus,
      selectedStock,
      selectedUnit: "Semua satuan",
      selectedPrice,
      selectedPartnerId: activeRole === "ADMIN" ? selectedPartnerId : activePartnerId,
      nowMs: currentTime,
    });
  }, [products, businessMode, searchTerm, selectedCategory, selectedStatus, selectedStock, selectedPrice, activeRole, selectedPartnerId, activePartnerId, currentTime]);

  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredProducts.length);
  const currentData = filteredProducts.slice(startIndex, endIndex);

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete || isDeleting) return;
    const target = productToDelete;
    setIsDeleting(true);
    setActionError(null);
    try {
      const result = await deleteProductFromStorage(target.id);
      setProductToDelete(null);
      if (!result.ok) {
        setActionError(result.message || `Gagal menghapus "${target.name}".`);
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      showToast("Item berhasil dihapus", `Data "${target.name}" telah dihapus dari katalog.`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmExportProductPdf = () => {
    downloadProductReportPdf({
      products: filteredProducts,
      totalCount: metrics.totalCount,
      activeCount: metrics.totalCount - metrics.inactiveCount,
      businessMode,
      isAdmin: activeRole === "ADMIN",
      selectedPartnerId,
      selectedCategory: businessMode === "Semua" ? selectedCategory : businessMode,
      selectedStatus,
      searchTerm,
    });
    setIsExportPreviewOpen(false);
    showToast("Laporan PDF berhasil diunduh", `${filteredProducts.length} item katalog telah diekspor ke dalam dokumen PDF.`);
  };

  const previewDateLabel = useMemo(() => {
    const refTime = currentTime > 0 ? new Date(currentTime) : new Date("2026-11-01T14:00:00+07:00");
    return formatTanggalWaktu(refTime);
  }, [currentTime]);

  return (
    <>
      <Breadcrumb items={[{ label: businessMode === "Produk" ? "Katalog Produk" : businessMode === "Jasa" ? "Katalog Jasa" : "Katalog" }]} />
      <ToastNotification
        status={toastStatus}
        title={toastConfig.title}
        description={toastConfig.description}
        variant={toastConfig.variant}
        onDismiss={handleDismissToast}
      />

      <ProductPageHeader businessMode={businessMode} isAdmin={activeRole === "ADMIN"} />

      <FormAlertBanner
        visible={Boolean(actionError)}
        title="Gagal menghapus item katalog"
        description={actionError || ""}
        onClose={() => setActionError(null)}
      />

      <ProductTableCard
        metrics={metrics}
        businessMode={businessMode}
        searchTerm={searchTerm}
        selectedCategory={selectedCategory}
        selectedStatus={selectedStatus}
        selectedStock={selectedStock}
        selectedPrice={selectedPrice}
        selectedPartnerId={selectedPartnerId}
        currentData={currentData}
        filteredCount={filteredProducts.length}
        safeCurrentPage={safeCurrentPage}
        totalPages={totalPages}
        startIndex={startIndex}
        endIndex={endIndex}
        onBusinessModeChange={handleBusinessModeChange}
        onSearchChange={(val) => { setSearchTerm(val); setCurrentPage(1); }}
        onCategoryChange={(val) => { setSelectedCategory(val); setCurrentPage(1); setSelectedStock("Semua stok"); }}
        onStatusChange={(val) => { setSelectedStatus(val); setCurrentPage(1); }}
        onStockChange={(val) => { setSelectedStock(val); setCurrentPage(1); }}
        onPriceChange={(val) => { setSelectedPrice(val); setCurrentPage(1); }}
        onPartnerFilterChange={(val) => { setSelectedPartnerId(val); setCurrentPage(1); }}
        onPageChange={(page) => page >= 1 && page <= totalPages && setCurrentPage(page)}
        onOpenExportModal={() => setIsExportPreviewOpen(true)}
        onRequestDelete={(item) => setProductToDelete(item)}
      />

      <ProductExportPdfModal
        open={isExportPreviewOpen}
        isAdmin={activeRole === "ADMIN"}
        selectedPartnerId={selectedPartnerId}
        onClose={() => setIsExportPreviewOpen(false)}
        onConfirmDownload={handleConfirmExportProductPdf}
        filteredProducts={filteredProducts}
        metrics={metrics}
        businessMode={businessMode}
        selectedCategory={selectedCategory}
        selectedStatus={selectedStatus}
        searchTerm={searchTerm}
        previewDateLabel={previewDateLabel}
      />

      <ProductDeleteModal
        product={productToDelete}
        isDeleting={isDeleting}
        onCancel={() => setProductToDelete(null)}
        onConfirm={() => void handleConfirmDeleteProduct()}
      />
    </>
  );
}
