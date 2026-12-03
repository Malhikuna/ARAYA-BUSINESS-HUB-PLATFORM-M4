"use client";

import React, { useEffect, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { findProductById, saveUpdatedProductToStorage, getStoredBusinessMode } from "@/lib/data/mock-products";
import { ProductCategory, ProductItem, BusinessMode } from "@/types/product";
import { ProductFormView, ProductFormValues } from "@/components/produk/ProductFormView";
import { useDevRole } from "@/lib/auth/dev-role";
import { SEEDED_PARTNER_JASA_ID, SEEDED_PARTNER_PRODUK_ID } from "@/lib/services/partner-directory";
import { useFreshForm } from "@/lib/use-fresh-form";

const MAX_PRICE_DIGITS = 12;
const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function UbahProdukContent() {
  const router = useRouter();
  const { formKey, leaveForm } = useFreshForm();
  const searchParams = useSearchParams();
  const isMounted = useIsMounted();
  const routeParams = useParams<{ id: string }>();
  const { isDev, activeRole } = useDevRole();
  const productId = routeParams?.id ? decodeURIComponent(routeParams.id) : "";
  const queryMode = searchParams.get("mode") as BusinessMode | null;
  const businessMode: BusinessMode = isDev
    ? activeRole === "ADMIN"
      ? "Semua"
      : activeRole === "PARTNER_PRODUCT"
      ? "Produk"
      : "Jasa"
    : (queryMode === "Produk" || queryMode === "Jasa" ? queryMode : getStoredBusinessMode());

  const product = isMounted ? findProductById(productId) : null;
  const isMismatchedRole = Boolean(
    isDev &&
      product &&
      ((activeRole === "PARTNER_PRODUCT" && product.category !== "Produk") ||
        (activeRole === "PARTNER_SERVICE" && product.category !== "Jasa"))
  );

  useEffect(() => {
    if (isMismatchedRole) {
      router.replace("/produk");
    }
  }, [isMismatchedRole, router]);

  if (!isMounted || isMismatchedRole) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat data item katalog...</p>
      </div>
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
          <p className="text-xs text-slate-500 mt-1">
            Data item dengan ID tersebut tidak ditemukan di katalog.
          </p>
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

  const initialIntegerPrice = product.price.split(".")[0].replace(/\D/g, "").slice(0, MAX_PRICE_DIGITS);

  const handleConfirmSave = (form: ProductFormValues) => {
    const validCategory = form.category as ProductCategory;
    const isProduct = validCategory === "Produk";
    const updatedItem: ProductItem = {
      ...product,
      name: form.name.trim(),
      category: validCategory,
      status: form.status,
      price: `${form.price.trim()}.00`,
      stock: isProduct ? (parseInt(form.stock || "0", 10) || 0) : undefined,
      unit: form.unit?.trim() || (isProduct ? "Unit" : "Paket"),
      description:
        form.description.trim() ||
        `Item ${validCategory.toLowerCase()} terdaftar untuk transaksi penawaran dan faktur.`,
    };
    saveUpdatedProductToStorage(updatedItem);
    leaveForm("/produk");
  };

  return (
    <ProductFormView
      key={`${product.id}-${formKey}-${activeRole}-${businessMode}`}
      mode="edit"
      businessMode={businessMode}
      sku={product.sku}
      initialValues={{
        partnerId:
          product.partnerId ||
          (product.category === "Jasa" ? SEEDED_PARTNER_JASA_ID : SEEDED_PARTNER_PRODUK_ID),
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
    <Suspense
      fallback={
        <div className="p-8 text-xs text-slate-500 flex items-center justify-center">
          Memuat data item katalog...
        </div>
      }
    >
      <UbahProdukContent />
    </Suspense>
  );
}
