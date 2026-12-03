"use client";

import React, { Suspense, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useFreshForm } from "@/lib/use-fresh-form";
import {
  generateProductSku,
  saveNewProductToStorage,
  subscribeProductStorage,
  getStoredBusinessMode,
  getServerStoredBusinessMode,
} from "@/lib/data/mock-products";
import { resolveCatalogBusinessMode } from "@/lib/product-filter";
import { useDevRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { ProductCategory, ProductItem, BusinessMode } from "@/types/product";
import { ProductFormView, ProductFormValues } from "@/components/produk/ProductFormView";

function TambahProdukContent() {
  const { formKey, leaveForm } = useFreshForm();
  const searchParams = useSearchParams();
  const { activeRole, tipeUsaha } = useDevRole();
  const storedBusinessMode = useSyncExternalStore(
    subscribeProductStorage,
    getStoredBusinessMode,
    getServerStoredBusinessMode
  );
  const queryMode = searchParams.get("mode");
  const adminFallbackMode: BusinessMode =
    queryMode === "Produk" || queryMode === "Jasa" ? queryMode : storedBusinessMode;
  const businessMode = resolveCatalogBusinessMode(activeRole, tipeUsaha, adminFallbackMode);

  const handleConfirmSave = (form: ProductFormValues) => {
    const validCategory: ProductCategory =
      businessMode === "Produk"
        ? "Produk"
        : businessMode === "Jasa"
        ? "Jasa"
        : (form.category as ProductCategory);
    const cleanName = form.name.trim();
    const cleanPrice = form.price.trim();
    const isProduct = validCategory === "Produk";

    const resolvedPartnerId =
      form.partnerId ||
      (activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
        ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
        : partnerService.resolveDefaultPartnerForRole(isProduct ? "PARTNER_PRODUCT" : "PARTNER_SERVICE").partner_id);

    const newItem: ProductItem = {
      id: `ITEM-${Date.now()}`,
      partnerId: resolvedPartnerId,
      sku: generateProductSku(cleanName, validCategory),
      name: cleanName,
      category: validCategory,
      price: `${cleanPrice}.00`,
      description:
        form.description.trim() ||
        `Item ${validCategory.toLowerCase()} terdaftar untuk transaksi penjualan.`,
      status: form.status || "Aktif",
      stock: isProduct ? (parseInt(form.stock || "0", 10) || 0) : undefined,
      unit: form.unit?.trim() || (isProduct ? "Unit" : "Paket"),
      createdAt: new Date().toISOString(),
    };

    saveNewProductToStorage(newItem);
    leaveForm("/produk");
  };

  return (
    <ProductFormView
      key={`${formKey}-${activeRole}-${businessMode}`}
      mode="create"
      businessMode={businessMode}
      onCancel={() => leaveForm("/produk")}
      onConfirmSave={handleConfirmSave}
    />
  );
}

export default function TambahProdukPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500 text-center">Memuat formulir katalog...</div>}>
      <TambahProdukContent />
    </Suspense>
  );
}
