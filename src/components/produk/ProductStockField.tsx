import React from "react";
import { AlertCircle } from "lucide-react";
import { formatRibuan } from "@/lib/format";
import { MAX_PRODUCT_STOCK_DIGITS } from "@/lib/product-form-validation";

export interface ProductStockFieldProps {
  stock: string;
  error?: string;
  onChange: (value: string) => void;
}

/**
 * Bidang input kuantitas stok gudang khusus produk barang fisik dengan pemisah ribuan titik.
 */
export function ProductStockField({ stock, error, onChange }: ProductStockFieldProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, "").slice(0, MAX_PRODUCT_STOCK_DIGITS);
    // Hapus angka 0 di depan jika diikuti angka lain (mis. "01" -> "1", "00" -> "0")
    const normalized = rawDigits.replace(/^0+(?=\d)/, "");
    onChange(normalized);
  };

  const handleBlur = () => {
    if (!stock.trim()) {
      onChange("0");
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (e.target.value === "0") {
      e.target.select();
    }
  };

  const displayValue = stock.trim() !== "" ? formatRibuan(stock) : "";

  return (
    <div>
      <label htmlFor="stock" className="block text-xs font-bold text-slate-800 mb-2">
        Stok <span className="text-red-500">*</span>
      </label>
      <div
        className={`rounded-lg bg-white border text-slate-800 transition-all ${
          error
            ? "border-red-500 ring-2 ring-red-500/10"
            : "border-slate-300 focus-within:ring-1 focus-within:ring-[#19376d]"
        }`}
      >
        <input
          id="stock"
          name="stock"
          type="text"
          inputMode="numeric"
          placeholder="0"
          value={displayValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className="w-full h-11 px-4 bg-transparent text-xs sm:text-sm text-right font-semibold tabular-nums placeholder:text-slate-400 outline-none"
          suppressHydrationWarning
        />
      </div>
      {error ? (
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600 mt-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500 mt-1.5">
          Jumlah unit tersedia saat ini (maks. 999.999).
        </p>
      )}
    </div>
  );
}
