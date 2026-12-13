"use client";

import React from "react";
import { AlertCircle } from "lucide-react";
import { formatRibuan } from "@/lib/format";
import { ProductFormErrors, ProductStatus } from "@/types/product";

const MAX_DESCRIPTION_LENGTH = 250;

export interface ProductPricingDescFieldsProps {
  price: string;
  description: string;
  status: ProductStatus;
  isProduct: boolean;
  isService: boolean;
  errors: ProductFormErrors;
  onPriceChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTextChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onToggleStatus: () => void;
}

/**
 * Bidang harga satuan, deskripsi wajib, dan switch status aktif/nonaktif produk/jasa.
 */
export function ProductPricingDescFields({
  price,
  description,
  status,
  isProduct,
  isService,
  errors,
  onPriceChange,
  onTextChange,
  onToggleStatus,
}: ProductPricingDescFieldsProps) {
  const isActiveStatus = status === "Aktif";

  return (
    <>
      {/* Harga (Rp) */}
      <div>
        <label htmlFor="price" className="block text-xs font-bold text-slate-800 mb-2">
          Harga (Rp) <span className="text-red-500">*</span>
        </label>
        <div
          className={`flex items-center h-11 rounded-lg overflow-hidden bg-white border text-slate-800 transition-all ${
            errors.price
              ? "border-red-500 ring-2 ring-red-500/10"
              : "border-slate-300 focus-within:ring-1 focus-within:ring-[#19376d]"
          }`}
        >
          <div className="h-full px-3.5 border-r border-slate-300 flex items-center justify-center text-xs font-semibold text-slate-700 bg-[#f0f4fa] shrink-0">
            Rp
          </div>
          <input
            id="price"
            name="price"
            type="text"
            inputMode="numeric"
            value={formatRibuan(price)}
            onChange={onPriceChange}
            placeholder={isProduct ? "8.900.000" : "1.500.000"}
            className="w-full h-full pl-3.5 pr-4 bg-transparent border-0 outline-none text-xs sm:text-sm placeholder:text-slate-400"
            suppressHydrationWarning
          />
        </div>
        {errors.price ? (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.price}</span>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 mt-1.5">
            {isProduct
              ? "Harga jual acuan per satuan barang."
              : "Tarif acuan layanan yang dapat disesuaikan kembali saat menyusun penawaran."}
          </p>
        )}
      </div>

      {/* Deskripsi */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label htmlFor="description" className="block text-xs font-bold text-slate-800">
            Deskripsi <span className="text-red-500">*</span>
          </label>
          <span className="text-[11px] text-slate-400">
            {description.length > 0
              ? `${description.length}/${MAX_DESCRIPTION_LENGTH} karakter`
              : `Maks. ${MAX_DESCRIPTION_LENGTH} karakter`}
          </span>
        </div>
        <div
          className={`relative rounded-lg bg-white border text-slate-800 transition-all ${
            errors.description
              ? "border-red-500 ring-1 ring-red-500/20"
              : "border-slate-300 focus-within:ring-1 focus-within:ring-[#19376d]"
          }`}
        >
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            onChange={onTextChange}
            placeholder={
              isProduct
                ? "Tulis spesifikasi ringkas, nomor model, atau catatan garansi produk..."
                : "Tulis deskripsi atau lingkup pekerjaan yang ditawarkan"
            }
            className={`w-full p-3.5 bg-transparent text-xs sm:text-sm placeholder:text-slate-400 outline-none resize-none ${
              errors.description ? "pr-10" : ""
            }`}
            suppressHydrationWarning
          />
          {errors.description && (
            <div className="absolute top-3.5 right-3.5 pointer-events-none">
              <AlertCircle className="w-4 h-4 text-red-500" aria-hidden="true" />
            </div>
          )}
        </div>
        {errors.description ? (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.description}</span>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 mt-1.5">
            Minimal 10 karakter. Deskripsi tampil di katalog untuk customer.
          </p>
        )}
      </div>

      {/* Status Produk / Jasa */}
      <div className="bg-[#f4f7fb] border border-slate-200/80 rounded-xl p-4 flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span id="status-katalog-label" className="text-xs font-bold text-slate-900">
              {isProduct ? "Status produk" : isService ? "Status jasa" : "Status katalog"}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                isActiveStatus ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"
              }`}
            >
              {status}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {isActiveStatus
              ? isProduct
                ? "Produk aktif tampil pada katalog penjualan dan tersedia untuk checkout pelanggan."
                : "Jasa aktif dapat langsung dipilih pada formulir penawaran."
              : "Item nonaktif disembunyikan sementara dari transaksi baru."}
          </p>
        </div>

        <button
          id="status"
          type="button"
          role="switch"
          aria-checked={isActiveStatus}
          aria-labelledby="status-katalog-label"
          onClick={onToggleStatus}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#19376d]/30 ${
            isActiveStatus ? "bg-[#19376d]" : "bg-slate-300"
          }`}
          suppressHydrationWarning
        >
          <span
            aria-hidden="true"
            className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
              isActiveStatus ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </>
  );
}
