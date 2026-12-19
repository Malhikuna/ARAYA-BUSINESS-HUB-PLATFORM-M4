import React from "react";
import { AlertTriangle, BadgeCheck, Eye, Info, Package } from "lucide-react";
import { formatRibuan } from "@/lib/format";

export interface ProductCatalogSidebarProps {
  mode: "create" | "edit" | "detail";
  categoryLabel: string;
  isProduct?: boolean;
  displayName: string;
  isNameFilled: boolean;
  descriptionText: string;
  isDescriptionError?: boolean;
  previewPrice: string;
  unit?: string;
  stock?: string;
  hasSubmittedError?: boolean;
  hasPriceError?: boolean;
}

function getPreviewPriceClass(priceText: string, compact = false): string {
  const len = priceText.length;
  if (len > 19) return "text-sm sm:text-base";
  if (len > 15) return "text-base sm:text-lg";
  if (len > 12) return "text-lg sm:text-xl";
  return compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl";
}

/**
 * Kartu pratinjau langsung (live preview) untuk formulir & detail Produk maupun Jasa.
 */
export function ProductCatalogSidebar({
  mode,
  categoryLabel,
  isProduct = false,
  displayName,
  isNameFilled,
  descriptionText,
  isDescriptionError = false,
  previewPrice,
  unit,
  stock,
  hasSubmittedError = false,
  hasPriceError = false,
}: ProductCatalogSidebarProps) {
  const cleanUnit = unit?.trim() || "";
  const unitLower = (cleanUnit || (isProduct ? "unit" : "paket")).toLowerCase();
  const displayStock = formatRibuan(stock?.trim() || "0") || "0";
  const productPriceClass = getPreviewPriceClass(previewPrice, false);
  const servicePriceClass = getPreviewPriceClass(previewPrice, true);

  if (isProduct) {
    return (
      <div className="lg:col-span-5 min-w-0 space-y-4">
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/90 space-y-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              <Eye className="w-3.5 h-3.5 text-[#19376d]" aria-hidden="true" />
              <span>Pratinjau produk</span>
            </div>
            {hasSubmittedError ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" aria-hidden="true" />
                <span>Data belum lengkap</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#d5f0f6] text-[#0f5368]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0e7490]" aria-hidden="true" />
                <span>Stok fisik</span>
              </span>
            )}
          </div>

          <div className="bg-[#f7f9fc] border border-slate-100 rounded-xl p-4 space-y-4 min-w-0 overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="text-[11px] font-semibold text-[#0e7490] block">
                  {categoryLabel || "Produk"}
                </span>
                <h2
                  className={`text-base sm:text-lg font-heading font-bold wrap-break-word [overflow-wrap:anywhere] ${
                    isNameFilled ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  {displayName}
                </h2>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#19376d] flex items-center justify-center shrink-0">
                <Package className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>

            <p
              className={`text-xs italic leading-relaxed wrap-break-word [overflow-wrap:anywhere] ${
                isDescriptionError ? "text-red-700" : "text-slate-500"
              }`}
            >
              {descriptionText}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 text-xs">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 block">Satuan kuantitas</span>
                <span className="font-semibold text-slate-800 mt-0.5 block truncate">
                  {cleanUnit || "-"}
                </span>
              </div>
              <div className="text-right min-w-0">
                <span className="text-[11px] text-slate-500 block">Estimasi stok awal</span>
                <span className="font-bold text-slate-900 tabular-nums mt-0.5 block truncate">
                  {displayStock} {unitLower}
                </span>
              </div>
            </div>

            <div className="bg-[#eef4ff] rounded-xl p-3.5 space-y-1 min-w-0 overflow-hidden">
              <span className="text-[11px] text-slate-500 block">Harga acuan penjualan</span>
              <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
                <span
                  className={`${productPriceClass} font-heading font-bold tabular-nums break-all leading-tight ${
                    hasPriceError ? "text-red-700" : "text-[#19376d]"
                  }`}
                >
                  {previewPrice}
                </span>
                <span className="text-xs text-slate-500 font-medium shrink-0">/ {unitLower}</span>
              </div>
            </div>
          </div>

          {mode === "create" && (
            <div className="bg-[#eef4ff] rounded-xl px-4 py-3.5 flex items-start gap-3">
              <Info className="w-4 h-4 text-[#0e7490] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs text-slate-700 leading-relaxed">
                Stok produk dikelola secara manual di halaman Katalog dan divalidasi ketersediaannya saat pelanggan melakukan checkout.
              </p>
            </div>
          )}
        </div>

        {mode === "create" && (
          <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-[#eef4ff] text-[#19376d] flex items-center justify-center shrink-0">
              <BadgeCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-heading font-bold text-slate-900 leading-snug">
                Validitas katalog
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Siap diedarkan ke mitra
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="lg:col-span-5 min-w-0">
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-slate-200/90 space-y-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase shrink-0">
            {categoryLabel === "Jasa" ? "Pratinjau jasa" : "Pratinjau katalog"}
          </span>
          {hasSubmittedError ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 shrink-0">
              <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" aria-hidden="true" />
              <span>Data belum lengkap</span>
            </span>
          ) : (
            <span
              className="inline-block max-w-44 truncate px-3 py-1 rounded-full text-[11px] font-semibold bg-[#eef4ff] text-[#19376d]"
              title={`per ${unitLower}`}
            >
              per {unitLower}
            </span>
          )}
        </div>

        <div className="py-3.5 border-y border-slate-200/80 space-y-1.5 min-w-0">
          <h2
            className={`text-base sm:text-lg font-heading font-bold wrap-break-word [overflow-wrap:anywhere] ${
              isNameFilled ? "text-slate-900" : "text-slate-500"
            }`}
          >
            {displayName}
          </h2>
          <p
            className={`text-xs italic leading-relaxed wrap-break-word [overflow-wrap:anywhere] ${
              isDescriptionError ? "text-red-700" : "text-slate-500"
            }`}
          >
            {descriptionText}
          </p>
        </div>

        <div className="pt-1 flex flex-wrap items-baseline justify-between gap-2 min-w-0">
          <span className="text-xs text-slate-500 font-medium shrink-0">Tarif acuan</span>
          <div className="flex items-baseline justify-end gap-1 flex-wrap min-w-0 max-w-full">
            <span
              className={`${servicePriceClass} font-heading font-bold tabular-nums break-all leading-tight ${
                hasPriceError ? "text-red-700" : "text-[#19376d]"
              }`}
            >
              {previewPrice}
            </span>
            <span className="text-xs text-slate-500 font-medium shrink-0">/ {unitLower}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
