"use client";

import React from "react";
import { AlertCircle, BadgeCheck, Briefcase, Package, Save } from "lucide-react";
import { BusinessMode, ProductCategory, ProductFormErrors } from "@/types/product";
import type { ProductFormValues } from "@/components/produk/ProductFormView";
import {
  ProductCategoryField,
  ProductPartnerField,
  ProductUnitField,
} from "@/components/produk/ProductCategoryUnitFields";
import { ProductStockField } from "@/components/produk/ProductStockField";
import { ProductPricingDescFields } from "@/components/produk/ProductPricingDescFields";
import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";

const MAX_NAME_LENGTH = 50;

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

  return (
    <div className="lg:col-span-7 bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-200/90">
      {/* Banner Tipe Usaha */}
      <div className="bg-[#f4f7fb] border border-slate-200/70 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 mb-6">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isProduct ? "bg-[#d5f0f6] text-[#0f5368]" : "bg-[#eef4ff] text-[#19376d]"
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
              suppressHydrationWarning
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
          {isProduct && (
            <ProductStockField
              stock={form.stock ?? "0"}
              error={errors.stock}
              onChange={onStockChange}
            />
          )}
        </div>

        <ProductPricingDescFields
          price={form.price}
          description={form.description}
          status={form.status}
          isProduct={isProduct}
          isService={isService}
          errors={errors}
          onPriceChange={onPriceChange}
          onTextChange={onTextChange}
          onToggleStatus={onToggleStatus}
        />

        {/* Aksi Batal & Simpan */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 h-10 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            suppressHydrationWarning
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
