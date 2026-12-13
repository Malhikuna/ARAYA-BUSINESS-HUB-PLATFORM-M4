"use client";

import React, { useState } from "react";
import { AlertCircle, Building2 } from "lucide-react";
import { ProductCategory, ProductFormErrors } from "@/types/product";
import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";
import { SelectDropdown } from "@/components/common/SelectDropdown";
import { MAX_PRODUCT_UNIT_LENGTH } from "@/lib/product-form-validation";

export const PRODUCT_UNIT_PRESETS = [
  "Unit",
  "Pcs",
  "Box",
  "Pack",
  "Set",
  "Lusin",
  "Rim",
  "Kg",
  "Liter",
] as const;

export const SERVICE_UNIT_PRESETS = [
  "Paket",
  "Sesi",
  "Jam",
  "Hari",
  "Bulan",
  "Proyek",
] as const;

const CUSTOM_UNIT_VALUE = "__CUSTOM__";

export function sanitizeCustomUnitInput(raw: string): string {
  return raw.replace(/[^a-zA-Z]/g, "").slice(0, MAX_PRODUCT_UNIT_LENGTH);
}

export function findMatchingUnitPreset(unit: string, isService: boolean): string | null {
  const trimmed = unit.trim().toLowerCase();
  if (!trimmed) return null;
  const presets = isService ? SERVICE_UNIT_PRESETS : PRODUCT_UNIT_PRESETS;
  return presets.find((item) => item.toLowerCase() === trimmed) ?? null;
}

export interface ProductPartnerFieldProps {
  partnerId: string;
  partners: VerifiedPartnerRecord[];
  disabled?: boolean;
  error?: string;
  onChange: (partnerId: string) => void;
}

/**
 * Dropdown "Partner pemilik" khusus Administrator Penjualan (PRD v4.2).
 * Memilih partner otomatis menentukan tipe usaha (Produk/Jasa); dikunci saat edit.
 */
export function ProductPartnerField({
  partnerId,
  partners,
  disabled = false,
  error,
  onChange,
}: ProductPartnerFieldProps) {
  return (
    <div>
      <label htmlFor="partnerId" className="block text-xs font-bold text-slate-800 mb-2">
        Partner pemilik <span className="text-red-500">*</span>
      </label>
      <SelectDropdown
        id="partnerId"
        name="partnerId"
        ariaLabel="Partner pemilik"
        disabled={disabled}
        value={partnerId}
        placeholder="Pilih partner pemilik terverifikasi"
        options={[
          { value: "", label: "Pilih partner pemilik terverifikasi" },
          ...partners.map((partner) => ({
            value: partner.partner_id,
            label: `${partner.nama_usaha} (${partner.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"})`,
          })),
        ]}
        onChange={onChange}
        leadingIcon={<Building2 aria-hidden="true" className="w-4 h-4 text-slate-400" />}
        triggerClassName={`h-11 px-3.5 rounded-lg border text-xs sm:text-sm ${
          disabled
            ? "bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed"
            : error
            ? "bg-white border-red-500 ring-2 ring-red-500/10 text-slate-800 cursor-pointer"
            : "bg-white border-slate-300 text-slate-800 focus:ring-1 focus:ring-[#19376d] cursor-pointer"
        }`}
      />
      {error ? (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 mt-1.5">
          {disabled
            ? "Partner pemilik dikunci dan tidak dapat dipindahkan setelah item tersimpan."
            : "Hanya partner terverifikasi; tipe usaha (Produk/Jasa) mengikuti partner terpilih."}
        </p>
      )}
    </div>
  );
}

export interface ProductCategoryFieldProps {
  category: "" | ProductCategory;
  error?: string;
  onChange: (category: "" | ProductCategory) => void;
}

/**
 * Dropdown kategori (Produk/Jasa) khusus Admin saat menambah dari tab "Semua".
 */
export function ProductCategoryField({
  category,
  error,
  onChange,
}: ProductCategoryFieldProps) {
  return (
    <div>
      <label htmlFor="category" className="block text-xs font-bold text-slate-800 mb-2">
        Kategori <span className="text-red-500">*</span>
      </label>
      <SelectDropdown
        id="category"
        name="category"
        ariaLabel="Kategori"
        value={category}
        placeholder="Pilih kategori"
        options={[
          { value: "", label: "Pilih kategori" },
          { value: "Produk", label: "Produk (Barang Fisik)" },
          { value: "Jasa", label: "Jasa (Layanan)" },
        ]}
        onChange={(nextCat) => onChange(nextCat as "" | ProductCategory)}
        triggerClassName={`h-11 px-4 rounded-lg bg-white border text-slate-800 text-xs sm:text-sm cursor-pointer ${
          error
            ? "border-red-500 ring-2 ring-red-500/10"
            : "border-slate-300 focus:ring-1 focus:ring-[#19376d]"
        }`}
      />
      {error && (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export interface ProductUnitFieldProps {
  unit: string;
  isService: boolean;
  error?: string;
  onChange: (unit: string) => void;
}

/**
 * Pemilih satuan umum (dropdown) dilengkapi opsi "Lainnya (ketik manual)..."
 * agar partner tetap fleksibel memasukkan satuan khusus.
 */
export function ProductUnitField({
  unit,
  isService,
  error,
  onChange,
}: ProductUnitFieldProps) {
  const presets = isService ? SERVICE_UNIT_PRESETS : PRODUCT_UNIT_PRESETS;
  const matchedPreset = findMatchingUnitPreset(unit, isService);
  const [manualMode, setManualMode] = useState(
    () => Boolean(unit.trim()) && !matchedPreset
  );

  const isCustomSelected = manualMode || (Boolean(unit.trim()) && !matchedPreset);
  const selectValue = isCustomSelected ? CUSTOM_UNIT_VALUE : matchedPreset || "";

  const handleSelectChange = (picked: string) => {
    if (picked === CUSTOM_UNIT_VALUE) {
      setManualMode(true);
      onChange("");
      return;
    }
    setManualMode(false);
    onChange(picked);
  };

  return (
    <div>
      <label htmlFor="unit" className="block text-xs font-bold text-slate-800 mb-2">
        Satuan <span className="text-red-500">*</span>
      </label>

      <SelectDropdown
        id="unit"
        name="unit"
        ariaLabel="Satuan"
        value={selectValue}
        placeholder="Pilih satuan"
        options={[
          { value: "", label: "Pilih satuan" },
          ...presets.map((preset) => ({ value: preset, label: preset })),
          { value: CUSTOM_UNIT_VALUE, label: "Lainnya (ketik manual)..." },
        ]}
        onChange={handleSelectChange}
        triggerClassName={`h-11 px-4 rounded-lg bg-white border text-slate-800 text-xs sm:text-sm cursor-pointer ${
          error && !isCustomSelected
            ? "border-red-500 ring-2 ring-red-500/10"
            : "border-slate-300 focus:ring-1 focus:ring-[#19376d]"
        }`}
      />

      {isCustomSelected && (
        <div
          className={`mt-2.5 flex items-center px-3.5 rounded-lg bg-white border text-slate-800 transition-all ${
            error
              ? "border-red-500 ring-2 ring-red-500/10"
              : "border-slate-300 focus-within:ring-1 focus-within:ring-[#19376d]"
          }`}
        >
          <input
            id="unit-custom"
            name="unitCustom"
            type="text"
            inputMode="text"
            maxLength={MAX_PRODUCT_UNIT_LENGTH}
            value={unit}
            onChange={(e) => onChange(sanitizeCustomUnitInput(e.target.value))}
            placeholder={
              isService
                ? "Ketik satuan jasa, mis. Laporan, Kunjungan"
                : "Ketik satuan barang, mis. Karton, Galon, Meter"
            }
            className="w-full h-10 bg-transparent text-xs sm:text-sm placeholder:text-slate-400 outline-none pr-2"
            suppressHydrationWarning
          />
          <span className="text-[11px] text-slate-400 font-medium shrink-0 select-none">
            {unit.length}/{MAX_PRODUCT_UNIT_LENGTH}
          </span>
        </div>
      )}

      {error ? (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 mt-1.5">
          {isCustomSelected
            ? `Hanya huruf tanpa angka, spasi, atau simbol (maks. ${MAX_PRODUCT_UNIT_LENGTH} huruf).`
            : isService
            ? "Pilih satuan penagihan umum atau ketik manual jika satuan khusus."
            : "Unit dasar kuantitas persediaan (pilih umum atau ketik manual)."}
        </p>
      )}
    </div>
  );
}

export type { ProductFormErrors };
