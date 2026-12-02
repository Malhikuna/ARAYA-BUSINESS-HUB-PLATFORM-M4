"use client";

import React from "react";
import { AlertCircle, BadgeCheck, Briefcase, Package, Save } from "lucide-react";
import { formatRibuan } from "@/lib/format";
import { BusinessMode, ProductCategory, ProductFormErrors } from "@/types/product";
import { ProductFormValues } from "@/components/produk/ProductFormView";
import {
  ProductCategoryField,
  ProductPartnerField,
  ProductUnitField,
} from "@/components/produk/ProductCategoryUnitFields";
import { ProductStockField } from "@/components/produk/ProductStockField";
import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";

const MAX_NAME_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 250;

export interface ProductFormFieldsProps {
  form: ProductFormValues;
  errors: ProductFormErrors;
  businessMode: BusinessMode;
  isEdit: boolean;
  isAdmin?: boolean;
  verifiedPartners?: VerifiedPartnerRecord[];
  isSubmitting: boolean;
  onPartnerChange?: (partnerId: string) => void;
  onCategoryChange: (cat: "" | ProductCategory) => void;
  onTextChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onUnitChange: (unit: string) => void;
  onStockChange: (stock: string) => void;
  onPriceChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleStatus: () => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

/**
 * Bidang isian formulir Tambah/Ubah Produk dan Jasa sesuai tipe usaha.
 */
export function ProductFormFields({
  form,
  errors,
  businessMode,
  isEdit,
  isAdmin = false,
  verifiedPartners = [],
  isSubmitting,
  onPartnerChange,
  onCategoryChange,
  onTextChange,
  onUnitChange,
  onStockChange,
  onPriceChange,
  onToggleStatus,
  onCancel,
  onSubmit,
}: ProductFormFieldsProps) {
  const isProduct = form.category === "Produk";
  const isService = form.category === "Jasa";
  const showPartnerField = isAdmin && verifiedPartners.length > 0 && Boolean(onPartnerChange);
  const showCategoryField = !isEdit && businessMode === "Semua" && !showPartnerField;
  const isActiveStatus = form.status === "Aktif";

  return (
    <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-200/90">
      {/* Banner Tipe Usaha */}
      <div className="bg-[#f4f7fb] border border-slate-200/70 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 mb-6">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isProduct
                ? "bg-[#d5f0f6] text-[#0f5368]"
                : "bg-[#eef4ff] text-[#19376d]"
            }`}
          >
            {isProduct ? (
              <Package className="w-4 h-4" aria-hidden="true" />
            ) : isService ? (
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Briefcase className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-slate-900">
              {isProduct
                ? "Tipe usaha: Produk"
                : isService
                ? "Tipe usaha: Jasa"
                : "Informasi item katalog"}
            </p>
            {isProduct && (
              <p className="text-[11px] text-slate-500">Sistem katalog stok terintegrasi</p>
            )}
          </div>
        </div>
        {businessMode === "Semua" && (isProduct || isService) && (
          <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#19376d] text-[11px] font-semibold whitespace-nowrap">
            Kategori: {form.category}
          </span>
        )}
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {showPartnerField && onPartnerChange && (
          <ProductPartnerField
            partnerId={form.partnerId || ""}
            partners={verifiedPartners}
            disabled={isEdit}
            error={errors.partnerId}
            onChange={onPartnerChange}
          />
        )}

        {showCategoryField && (
          <ProductCategoryField
            category={form.category}
            error={errors.category}
            onChange={onCategoryChange}
          />
        )}

        {/* Nama Produk / Jasa */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="name" className="block text-xs font-bold text-slate-800">
              {isProduct ? "Nama produk" : isService ? "Nama jasa" : "Nama item"}{" "}
              <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {form.name.length > 0
                ? `${form.name.length}/${MAX_NAME_LENGTH}`
                : `Maks. ${MAX_NAME_LENGTH}`}
            </span>
          </div>
          <div
            className={`relative rounded-lg bg-white border text-slate-800 transition-all ${
              errors.name
                ? "border-red-500 ring-2 ring-red-500/10"
                : "border-slate-300 focus-within:ring-1 focus-within:ring-[#19376d]"
            }`}
          >
            <input
              id="name"
              name="name"
              type="text"
              maxLength={MAX_NAME_LENGTH}
              value={form.name}
              onChange={onTextChange}
              placeholder={
                isProduct
                  ? "Contoh: Laptop kantor 14 inci"
                  : isService
                  ? "Contoh: Paket konsultasi bisnis"
                  : "Contoh: Nama produk atau jasa"
              }
              className="w-full h-11 px-4 bg-transparent text-xs sm:text-sm placeholder:text-slate-400 outline-none"
            />
            {errors.name && (
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
                <AlertCircle className="w-4 h-4 text-red-600" aria-hidden="true" />
              </div>
            )}
          </div>
          {errors.name ? (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.name}</span>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 mt-1.5">
              {isProduct
                ? "Gunakan nama spesifik dan jelas agar mudah diidentifikasi saat transaksi."
                : "Gunakan nama yang jelas agar mudah diidentifikasi saat menyusun penawaran."}
            </p>
          )}
        </div>

        {/* Satuan (+ Stok sejajar khusus Produk) */}
        <div className={isProduct ? "grid grid-cols-1 sm:grid-cols-2 gap-4 items-start" : "block"}>
          <ProductUnitField
            key={form.category || "default"}
            unit={form.unit || ""}
            isService={isService}
            error={errors.unit}
            onChange={onUnitChange}
          />
          {isProduct && <ProductStockField stock={form.stock ?? "0"} onChange={onStockChange} />}
        </div>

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
              value={formatRibuan(form.price)}
              onChange={onPriceChange}
              placeholder={isProduct ? "8.900.000" : "1.500.000"}
              className="w-full h-full pl-3.5 pr-4 bg-transparent border-0 outline-none text-xs sm:text-sm placeholder:text-slate-400"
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
                : "Harga acuan; dapat disesuaikan saat membuat penawaran."}
            </p>
          )}
        </div>

        {/* Deskripsi */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="description" className="block text-xs font-bold text-slate-800">
              {isService
                ? "Deskripsi / lingkup pekerjaan (opsional)"
                : "Deskripsi (opsional)"}
            </label>
            <span className="text-[11px] text-slate-400">
              {form.description.length}/{MAX_DESCRIPTION_LENGTH} karakter
            </span>
          </div>
          <div className="rounded-lg bg-white border border-slate-300 text-slate-800 focus-within:ring-1 focus-within:ring-[#19376d] transition-all">
            <textarea
              id="description"
              name="description"
              rows={3}
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={form.description}
              onChange={onTextChange}
              placeholder={
                isProduct
                  ? "Tulis spesifikasi ringkas, nomor model, atau catatan garansi produk..."
                  : "Tulis deskripsi atau lingkup pekerjaan yang ditawarkan..."
              }
              className="w-full p-3.5 bg-transparent text-xs sm:text-sm placeholder:text-slate-400 outline-none resize-none"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {isProduct
              ? "Maks. 250 karakter. Rincian ini akan tampil pada invoice dan pesanan."
              : "Maks. 250 karakter. Rincian ini akan tampil pada penawaran dan invoice."}
          </p>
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
                  isActiveStatus
                    ? "bg-[#d5f0f6] text-[#0f5368]"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {form.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {isActiveStatus
                ? isProduct
                  ? "Produk aktif dapat langsung dipilih saat membuat invoice atau order."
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
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                isActiveStatus ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Aksi Batal & Simpan */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 h-10 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isSubmitting ? "Menyimpan..." : isEdit ? "Simpan perubahan" : "Simpan"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
