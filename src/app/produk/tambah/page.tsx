"use client";

import React, { Suspense, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useFreshForm } from "@/lib/use-fresh-form";
import {
  saveNewProductToStorage,
  subscribeProductStorage,
  getStoredBusinessMode,
  getServerStoredBusinessMode,
} from "@/lib/data/mock-products";
import { resolveCatalogBusinessMode } from "@/lib/product-filter";
import { mapServerProductFieldErrors } from "@/lib/product-form-validation";
import { useDevRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { ProductCategory, ProductItem, BusinessMode } from "@/types/product";
import { ProductFormView, ProductFormValues, ProductSaveResult } from "@/components/produk/ProductFormView";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";

function TambahProdukContent() {
  const { formKey, leaveForm } = useFreshForm();
  const searchParams = useSearchParams();
  const { activeRole, activePartnerId, tipeUsaha, profile } = useDevRole();
  const storedBusinessMode = useSyncExternalStore(
    subscribeProductStorage,
    getStoredBusinessMode,
    getServerStoredBusinessMode
  );
  const queryMode = searchParams.get("mode");
  const normalizedQueryMode = (queryMode || "").trim().toLowerCase();
  const isServiceHittingProductForm =
    activeRole === "PARTNER_SERVICE" &&
    (normalizedQueryMode === "produk" || normalizedQueryMode === "product");
  const isProductHittingServiceForm =
    activeRole === "PARTNER_PRODUCT" &&
    (normalizedQueryMode === "jasa" || normalizedQueryMode === "service");

  if (isServiceHittingProductForm || isProductHittingServiceForm) {
    return (
      <AccessRestrictedCard
        title={isServiceHittingProductForm ? "Akses Khusus Partner Produk" : "Akses Khusus Partner Jasa"}
        description={
          isServiceHittingProductForm
            ? "Formulir tambah produk barang hanya tersedia untuk akun Partner Produk. Anda dapat menambahkan layanan baru melalui formulir Tambah Jasa."
            : "Formulir tambah layanan jasa hanya tersedia untuk akun Partner Jasa. Anda dapat menambahkan barang baru melalui formulir Tambah Produk."
        }
        roleLabel={profile.roleLabel}
        backHref="/produk"
        backLabel={isServiceHittingProductForm ? "Kembali ke Katalog Jasa" : "Kembali ke Katalog Produk"}
        secondaryHref={isServiceHittingProductForm ? "/produk/tambah?mode=Jasa" : "/produk/tambah?mode=Produk"}
        secondaryLabel={isServiceHittingProductForm ? "Buka Tambah Jasa" : "Buka Tambah Produk"}
        breadcrumbItems={[
          { label: isServiceHittingProductForm ? "Jasa" : "Produk", href: "/produk" },
          { label: "Akses Dibatasi" },
        ]}
      />
    );
  }
  // BR-02 / UC-01: Admin selalu melihat seluruh partner terverifikasi di dropdown Partner pemilik.
  const adminFallbackMode: BusinessMode =
    activeRole === "ADMIN"
      ? "Semua"
      : queryMode === "Produk" || queryMode === "Jasa"
      ? queryMode
      : storedBusinessMode;
  const businessMode = resolveCatalogBusinessMode(activeRole, tipeUsaha, adminFallbackMode);

  const handleConfirmSave = async (form: ProductFormValues): Promise<ProductSaveResult | void> => {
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
      activePartnerId ||
      (activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
        ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
        : partnerService.resolveDefaultPartnerForRole(isProduct ? "PARTNER_PRODUCT" : "PARTNER_SERVICE").partner_id);

    const newItem: ProductItem = {
      id: `ITEM-${Date.now()}`,
      partnerId: resolvedPartnerId,
      sku: "",
      name: cleanName,
      category: validCategory,
      price: `${cleanPrice}.00`,
      description: form.description.trim(),
      status: form.status || "Aktif",
      stock: isProduct ? (parseInt(form.stock || "0", 10) || 0) : undefined,
      unit: form.unit?.trim() || (isProduct ? "Unit" : "Paket"),
      createdAt: new Date().toISOString(),
    };

    const result = await saveNewProductToStorage(newItem);
    if (!result.ok) {
      return {
        error: result.message || "Gagal menyimpan item katalog ke server.",
        fields: mapServerProductFieldErrors(result.fields),
      };
    }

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
