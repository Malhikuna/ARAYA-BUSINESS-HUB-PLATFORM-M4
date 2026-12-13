"use client";

import React from "react";
import Link from "next/link";
import { Building2, Package, Pencil } from "lucide-react";
import { formatRupiah, formatRibuan } from "@/lib/format";
import { ProductItem, BusinessMode } from "@/types/product";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { ProductCatalogSidebar } from "@/components/produk/ProductCatalogSidebar";
import { partnerService } from "@/lib/services/partner-directory";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";

export interface ProductDetailViewProps {
  product: ProductItem;
  businessMode?: BusinessMode;
  isAdmin?: boolean;
}

export function ProductDetailView({
  product,
  businessMode = "Semua",
  isAdmin = false,
}: ProductDetailViewProps) {
  const integerPrice = product.price.split(".")[0].replace(/\D/g, "");
  const isActive = product.status === "Aktif";
  const isProduct = product.category === "Produk";
  const isServiceOnly = businessMode === "Jasa";
  const verifiedPartners = useVerifiedPartners();
  const partnerRecord = isAdmin
    ? verifiedPartners.find(
        (partner) => partner.partner_id.toLowerCase() === (product.partnerId || "").toLowerCase()
      ) ??
      partnerService.findVerifiedById(product.partnerId) ??
      partnerService.resolveDefaultPartnerForRole(
        isProduct ? "PARTNER_PRODUCT" : "PARTNER_SERVICE"
      )
    : null;

  return (
    <>
      <Breadcrumb
        separator="/"
        items={[
          { label: isAdmin ? "Katalog" : isProduct ? "Katalog Produk" : "Katalog Jasa", href: "/produk" },
          { label: isProduct ? "Detail Produk" : "Detail Jasa" },
        ]}
        className="mb-3"
      />
      <BackLink
        href="/produk"
        label={isAdmin ? "Kembali ke Katalog" : isProduct ? "Kembali ke daftar produk" : "Kembali ke Katalog Jasa"}
      />

      <div className="mb-6">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold text-slate-900 tracking-tight">
          {isProduct ? "Detail Item Produk" : "Detail Layanan Jasa"}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          {isProduct
            ? "Rincian informasi item produk fisik, stok gudang, dan harga satuan pada katalog penjualan."
            : "Rincian informasi paket layanan jasa profesional dan tarif acuan pada katalog penawaran."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 min-w-0 overflow-hidden bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-300/90 space-y-5">
          <div className="bg-[#f0f4fa] rounded-xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-xs sm:text-sm">
              <Package className="w-4 h-4 text-[#19376d]" />
              <span>Rincian item katalog</span>
            </div>
            <div className="flex items-center gap-2.5">
              {isProduct && !isServiceOnly && (
                <span className="text-xs text-slate-500 font-mono font-semibold">
                  SKU: {product.sku}
                </span>
              )}
              {isActive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Aktif</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Nonaktif</span>
                </span>
              )}
            </div>
          </div>

          {isAdmin && partnerRecord && (
            <div>
              <span className="block text-xs font-bold text-slate-800 mb-2">Partner pemilik</span>
              <div className="w-full min-h-11 px-4 py-2.5 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 aria-hidden="true" className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">{partnerRecord.nama_usaha}</span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                    partnerRecord.tipe_usaha === "PRODUCT"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-indigo-50 text-indigo-700"
                  }`}
                >
                  {partnerRecord.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"}
                </span>
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-bold text-slate-800 mb-2">Nama item katalog</span>
            <div className="w-full min-h-11 px-4 py-2.5 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900 flex items-center wrap-break-word [overflow-wrap:anywhere]">
              {product.name}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-bold text-slate-800 mb-2">Kategori</span>
              <div className="w-full h-11 px-4 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-800 flex items-center">
                {product.category === "Produk" ? "Produk (Barang Fisik)" : "Jasa (Layanan)"}
              </div>
            </div>
            <div>
              <span className="block text-xs font-bold text-slate-800 mb-2">Status katalog</span>
              <div className="w-full h-11 px-4 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-800 flex items-center">
                {product.status}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isProduct ? (
              <>
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 mb-2">Stok Tersedia</span>
                  <div
                    className="w-full h-11 px-4 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm font-bold text-[#19376d] tabular-nums flex items-center min-w-0 overflow-hidden"
                    title={`${formatRibuan(String(product.stock ?? 0)) || "0"} ${product.unit || "Unit"}`}
                  >
                    <span className="truncate">
                      {formatRibuan(String(product.stock ?? 0)) || "0"} {product.unit || "Unit"}
                    </span>
                  </div>
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-slate-800 mb-2">Satuan Barang</span>
                  <div
                    className="w-full h-11 px-4 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-800 flex items-center min-w-0 overflow-hidden"
                    title={product.unit || "Unit"}
                  >
                    <span className="truncate">{product.unit || "Unit"}</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="min-w-0">
                <span className="block text-xs font-bold text-slate-800 mb-2">Satuan Layanan</span>
                <div
                  className="w-full h-11 px-4 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-800 flex items-center min-w-0 overflow-hidden"
                  title={`Per ${product.unit || "Paket"}`}
                >
                  <span className="truncate">Per {product.unit || "Paket"}</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <span className="block text-xs font-bold text-slate-800 mb-2">Harga Satuan Acuan (Rp)</span>
            <div className="flex items-center h-11 rounded-lg overflow-hidden bg-[#f8fafc] border border-slate-200">
              <div className="h-full px-3.5 bg-[#f0f4fa] border-r border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 select-none shrink-0">
                Rp
              </div>
              <div className="w-full px-3.5 text-xs sm:text-sm font-semibold text-slate-900">
                {formatRibuan(integerPrice)}
              </div>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {isProduct
                ? "Harga jual acuan per satuan barang."
                : "Tarif acuan layanan yang dapat disesuaikan kembali saat menyusun penawaran."}
            </p>
          </div>

          <div>
            <span className="block text-xs font-bold text-slate-800 mb-2">Deskripsi</span>
            <div className="w-full min-h-24 p-3.5 rounded-lg bg-[#f8fafc] border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed wrap-break-word [overflow-wrap:anywhere]">
              {product.description}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-300 flex items-center justify-end gap-3">
            <Link
              href="/produk"
              className="px-5 h-10 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center justify-center transition-colors"
            >
              Kembali
            </Link>
            <Link
              href={`/produk/ubah/${product.id}`}
              className="px-5 h-10 rounded-lg bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{isProduct ? "Ubah Produk" : "Ubah Jasa"}</span>
            </Link>
          </div>
        </div>

        <ProductCatalogSidebar
          mode="detail"
          isProduct={isProduct}
          categoryLabel={product.category}
          displayName={product.name}
          isNameFilled
          descriptionText={product.description}
          previewPrice={formatRupiah(product.price)}
          unit={product.unit}
          stock={product.stock !== undefined ? String(product.stock) : undefined}
        />
      </div>
    </>
  );
}
