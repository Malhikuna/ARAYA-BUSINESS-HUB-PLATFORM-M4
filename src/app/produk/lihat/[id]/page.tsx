"use client";

import React, { useEffect, useState, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import {
  findProductById,
  fetchProductByIdFromDatabase,
} from "@/lib/data/mock-products";
import { ProductItem, BusinessMode } from "@/types/product";
import { resolveCatalogBusinessMode } from "@/lib/product-filter";
import { ProductDetailView } from "@/components/produk/ProductDetailView";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { useDevRole } from "@/lib/auth/dev-role";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

function resolveCatalogRestriction(params: {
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
        description: "Item ini merupakan layanan jasa dan hanya dapat dilihat oleh akun Partner Jasa.",
      };
    }
    if (activeRole === "PARTNER_SERVICE" && product.category !== "Jasa") {
      return {
        title: "Akses Khusus Partner Produk",
        description: "Item ini merupakan produk barang dan hanya dapat dilihat oleh akun Partner Produk.",
      };
    }
    if (activePartnerId && itemPartnerId && itemPartnerId.toLowerCase() !== activePartnerId.toLowerCase()) {
      const label = activeRole === "PARTNER_SERVICE" ? "layanan jasa" : "produk";
      return {
        title: "Data Milik Partner Lain",
        description: `Anda tidak memiliki izin untuk melihat ${label} milik partner lain.`,
      };
    }
  }
  if (apiForbidden) {
    const msg = apiMessage || "Anda tidak memiliki izin untuk mengakses item katalog ini.";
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

function LihatProdukContent() {
  const isMounted = useIsMounted();
  const routeParams = useParams<{ id: string }>();
  const { activeRole, activePartnerId: sessionPartnerId, tipeUsaha, profile } = useDevRole();
  const productId = routeParams?.id ? decodeURIComponent(routeParams.id) : "";
  const activePartnerId = sessionPartnerId ?? undefined;

  const cachedProduct = isMounted ? findProductById(productId) : null;
  const [apiFetchState, setApiFetchState] = useState<{
    key: string;
    item: ProductItem | null;
    forbidden: boolean;
    message?: string;
  } | null>(null);
  const fetchKey = `${productId}:${activeRole}`;
  const needsApiFetch = Boolean(isMounted && !cachedProduct && UUID_REGEX.test(productId));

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
  const restriction = resolveCatalogRestriction({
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
        <p className="text-xs text-slate-500 font-medium">Memuat detail item katalog...</p>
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
          <p className="text-xs text-slate-500 mt-1">
            Data item katalog dengan ID tersebut tidak ditemukan.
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

  const businessMode: BusinessMode = resolveCatalogBusinessMode(
    activeRole,
    tipeUsaha,
    "Semua"
  );
  return <ProductDetailView product={product} businessMode={businessMode} isAdmin={activeRole === "ADMIN"} />;
}

export default function LihatProdukPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500 flex items-center justify-center">Memuat detail item katalog...</div>}>
      <LihatProdukContent />
    </Suspense>
  );
}
