"use client";

import React, { useEffect, useState, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import {
  findProductById,
  fetchProductByIdFromDatabase,
  saveUpdatedProductToStorage,
} from "@/lib/data/mock-products";
import { ProductCategory, ProductItem, BusinessMode } from "@/types/product";
import { resolveCatalogBusinessMode } from "@/lib/product-filter";
import { ProductFormView, ProductFormValues, ProductSaveResult } from "@/components/produk/ProductFormView";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { mapServerProductFieldErrors } from "@/lib/product-form-validation";
import { useDevRole } from "@/lib/auth/dev-role";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";
import { useFreshForm } from "@/lib/use-fresh-form";

const MAX_PRICE_DIGITS = 12;
const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

function resolveCatalogEditRestriction(params: {
  activeRole: string;
  activePartnerId?: string;
  product: ProductItem | null;
  itemPartnerId?: string;
  apiForbidden: boolean;
  apiMessage?: string;
}): { title: string; description: string } | null {
  const { activeRole, activePartnerId, product, itemPartnerId, apiForbidden, apiMessage } = params;
  if (product) {
    if (activeRole === "PARTNER_PRODUCT" && product.category !== "Produk") {
      return {
        title: "Akses Khusus Partner Jasa",
        description: "Item ini merupakan layanan jasa dan hanya dapat diubah oleh akun Partner Jasa.",
      };
    }
    if (activeRole === "PARTNER_SERVICE" && product.category !== "Jasa") {
      return {
        title: "Akses Khusus Partner Produk",
        description: "Item ini merupakan produk barang dan hanya dapat diubah oleh akun Partner Produk.",
      };
    }
    if (activePartnerId && itemPartnerId && itemPartnerId.toLowerCase() !== activePartnerId.toLowerCase()) {
      const label = activeRole === "PARTNER_SERVICE" ? "layanan jasa" : "produk";
      return {
        title: "Data Milik Partner Lain",
        description: `Anda tidak memiliki izin untuk mengubah ${label} milik partner lain.`,
      };
    }
  }
  if (apiForbidden) {
    const rawMsg = apiMessage || "Anda tidak memiliki izin untuk mengubah item katalog ini.";
    const msg = rawMsg.replace(/untuk mengakses /i, "untuk mengubah ");
    const lower = msg.toLowerCase();
    const title = lower.includes("partner jasa")
      ? "Akses Khusus Partner Jasa"
      : lower.includes("partner produk")
      ? "Akses Khusus Partner Produk"
      : "Data Milik Partner Lain";
    return { title, description: msg };
  }
  return null;
}

function UbahProdukContent() {
  const { formKey, leaveForm } = useFreshForm();
  const isMounted = useIsMounted();
  const routeParams = useParams<{ id: string }>();
  const { activeRole, activePartnerId: sessionPartnerId, tipeUsaha, profile } = useDevRole();
  const productId = routeParams?.id ? decodeURIComponent(routeParams.id) : "";
  const businessMode: BusinessMode = resolveCatalogBusinessMode(
    activeRole,
    tipeUsaha,
    "Semua"
  );

  const activePartnerId = sessionPartnerId ?? undefined;

  const cachedProduct = isMounted ? findProductById(productId) : null;
  const isUuidId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId);
  const [apiFetchState, setApiFetchState] = useState<{
    key: string;
    item: ProductItem | null;
    forbidden: boolean;
    message?: string;
  } | null>(null);
  const fetchKey = `${productId}:${activeRole}`;
  const needsApiFetch = Boolean(isMounted && !cachedProduct && isUuidId);

  useEffect(() => {
    if (!needsApiFetch) return;
    let active = true;
    fetchProductByIdFromDatabase(productId).then((res) => {
      if (!active) return;
      setApiFetchState({
        key: fetchKey,
        item: res.ok ? res.item : null,
        forbidden: !res.ok && res.status === 403,
        message: !res.ok ? res.message : undefined,
      });
    });
    return () => {
      active = false;
    };
  }, [needsApiFetch, productId, fetchKey]);

  const resolvedApi = apiFetchState?.key === fetchKey ? apiFetchState : null;
  const isLoadingApi = needsApiFetch && !resolvedApi;
  const product = cachedProduct || resolvedApi?.item || null;
  const itemPartnerId = product
    ? product.partnerId ||
      (product.category === "Jasa" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID)
    : undefined;
  const restriction = resolveCatalogEditRestriction({
    activeRole,
    activePartnerId,
    product,
    itemPartnerId,
    apiForbidden: Boolean(resolvedApi?.forbidden),
    apiMessage: resolvedApi?.message,
  });

  if (!isMounted || isLoadingApi) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat data item katalog...</p>
      </div>
    );
  }

  if (restriction) {
    const catalogLabel = activeRole === "PARTNER_SERVICE" ? "Katalog Jasa" : "Katalog Produk";
    return (
      <AccessRestrictedCard
        title={restriction.title}
        description={restriction.description}
        roleLabel={profile.roleLabel}
        backHref="/produk"
        backLabel={`Kembali ke ${catalogLabel}`}
        breadcrumbItems={[
          { label: activeRole === "PARTNER_SERVICE" ? "Jasa" : "Produk", href: "/produk" },
          { label: "Akses Dibatasi" },
        ]}
      />
    );
  }

  if (!product) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">Item Katalog Tidak Ditemukan</h2>
          <p className="text-xs text-slate-500 mt-1">Data item dengan ID tersebut tidak ditemukan di katalog.</p>
        </div>
        <Link
          href="/produk"
          className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#19376d] text-white text-xs font-semibold hover:bg-[#122852] transition-colors"
        >
          Kembali ke katalog
        </Link>
      </div>
    );
  }

  const [rawIntPart, rawFracPart = "00"] = product.price.split(".");
  const initialIntegerPrice = rawIntPart.replace(/\D/g, "").slice(0, MAX_PRICE_DIGITS);
  const initialCents = rawFracPart.replace(/\D/g, "").padEnd(2, "0").slice(0, 2);

  const handleConfirmSave = async (form: ProductFormValues): Promise<ProductSaveResult | void> => {
    const validCategory = form.category as ProductCategory;
    const isProduct = validCategory === "Produk";
    const trimmedPrice = form.price.trim();
    const resolvedPrice = trimmedPrice.includes(".")
      ? trimmedPrice
      : trimmedPrice === initialIntegerPrice && initialCents !== "00"
      ? `${trimmedPrice}.${initialCents}`
      : `${trimmedPrice}.00`;
    const updatedItem: ProductItem = {
      ...product,
      name: form.name.trim(),
      category: validCategory,
      status: form.status,
      price: resolvedPrice,
      stock: isProduct ? (parseInt(form.stock || "0", 10) || 0) : undefined,
      unit: form.unit?.trim() || (isProduct ? "Unit" : "Paket"),
      description: form.description.trim(),
    };
    const result = await saveUpdatedProductToStorage(updatedItem);
    if (!result.ok) {
      return {
        error: result.message || "Gagal memperbarui data item katalog di server.",
        fields: mapServerProductFieldErrors(result.fields),
      };
    }
    leaveForm("/produk");
  };

  return (
    <ProductFormView
      key={`${product.id}-${formKey}-${activeRole}-${businessMode}`}
      mode="edit"
      businessMode={businessMode}
      sku={product.sku}
      initialValues={{
        partnerId: itemPartnerId,
        name: product.name,
        category: product.category,
        status: product.status,
        price: initialIntegerPrice,
        description: product.description,
        stock: product.stock !== undefined ? String(product.stock) : "0",
        unit: product.unit || (product.category === "Produk" ? "Unit" : "Paket"),
      }}
      onCancel={() => leaveForm("/produk")}
      onConfirmSave={handleConfirmSave}
    />
  );
}

export default function UbahProdukPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500 flex items-center justify-center">Memuat data item katalog...</div>}>
      <UbahProdukContent />
    </Suspense>
  );
}
