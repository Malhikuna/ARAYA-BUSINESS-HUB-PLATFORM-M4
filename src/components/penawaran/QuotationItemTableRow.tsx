"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import { ProductItem } from "@/types/product";
import { QuotationFormItem } from "@/types/quotation";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { SelectDropdown } from "@/components/common/SelectDropdown";
import {
  MAX_QUOTATION_ITEM_DESC_LENGTH,
  MAX_QUOTATION_ITEM_QUANTITY,
  parseQuotationQuantityInput,
} from "@/lib/quotation-form-validation";

const MAX_QTY_DIGITS = String(MAX_QUOTATION_ITEM_QUANTITY).length;
const ALLOWED_NAV_KEYS = new Set([
  "Backspace", "Delete", "Tab", "Escape", "Enter", "ArrowLeft", "ArrowRight", "Home", "End",
]);

export interface QuotationItemTableRowProps {
  row: QuotationFormItem;
  index: number;
  activeServices: ProductItem[];
  hasAttemptedSubmit: boolean;
  qtyHint?: string;
  onSetQtyHint: (index: number, hint: string | null) => void;
  onProductChange: (index: number, productId: string) => void;
  onDescriptionChange: (index: number, description: string) => void;
  onQuantityChange: (index: number, quantity: number) => void;
  onUnitPriceChange?: (index: number, unitPrice: number) => void;
  onRemoveItem: (index: number) => void;
}

export function QuotationItemTableRow({
  row,
  index,
  activeServices,
  hasAttemptedSubmit,
  qtyHint,
  onSetQtyHint,
  onProductChange,
  onDescriptionChange,
  onQuantityChange,
  onUnitPriceChange,
  onRemoveItem,
}: QuotationItemTableRowProps) {
  const showErrorService = hasAttemptedSubmit && !row.product_service_id;
  const showErrorQty = hasAttemptedSubmit && row.quantity <= 0;
  const showErrorPrice =
    hasAttemptedSubmit &&
    Boolean(row.product_service_id) &&
    (!Number.isFinite(row.unit_price) || row.unit_price <= 0);

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || ALLOWED_NAV_KEYS.has(e.key)) return;
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
      onSetQtyHint(index, "Hanya angka bulat");
      return;
    }
    const currentText = e.currentTarget.value;
    const selectionLen = (e.currentTarget.selectionEnd ?? 0) - (e.currentTarget.selectionStart ?? 0);
    if (e.key === "0" && (currentText === "" || selectionLen === currentText.length)) {
      e.preventDefault();
      onSetQtyHint(index, "Minimal 1");
      return;
    }
    if (currentText.length >= MAX_QTY_DIGITS && selectionLen === 0) {
      e.preventDefault();
      onSetQtyHint(index, `Maks. ${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}`);
      return;
    }
    onSetQtyHint(index, null);
  };

  return (
    <tr className="hover:bg-slate-50/70 transition-colors align-top">
      <td className="px-4 py-3.5 min-w-70 sm:min-w-85">
        <div className="space-y-1.5">
          <SelectDropdown
            ariaLabel={`Pilih jasa baris ${index + 1}`}
            value={row.product_service_id}
            placeholder="Pilih jasa aktif..."
            options={[
              { value: "", label: "Pilih jasa aktif..." },
              ...(row.product_service_id &&
              !activeServices.some((p) => p.id === row.product_service_id)
                ? [{ value: row.product_service_id, label: row.name || row.product_service_id }]
                : []),
              ...activeServices.map((p) => ({ value: p.id, label: p.name })),
            ]}
            onChange={(nextId) => onProductChange(index, nextId)}
            triggerClassName={`h-9.5 px-3 rounded-xl border text-xs font-medium focus:ring-2 focus:ring-[#19376d]/20 focus:border-[#19376d] cursor-pointer ${
              showErrorService
                ? "border-red-500 ring-1 ring-red-500 bg-red-50/20 text-slate-800"
                : row.product_service_id
                ? "border-blue-200 bg-[#eef4ff]/60 text-[#19376d] font-semibold"
                : "border-slate-200 bg-white text-slate-800"
            }`}
            chevronClassName="w-4 h-4 text-slate-400"
          />
          {row.product_service_id && (
            <div className="text-slate-500 hover:shadow-[inset_0_-1px_0_0_#e2e8f0] transition-shadow">
              <input
                type="text"
                maxLength={MAX_QUOTATION_ITEM_DESC_LENGTH}
                value={row.description || ""}
                onChange={(e) => onDescriptionChange(index, e.target.value)}
                placeholder="Tambahkan deskripsi atau rincian layanan..."
                className="w-full text-xs placeholder:text-slate-400 bg-transparent outline-none pb-0.5 focus:shadow-[inset_0_-1px_0_0_#19376d] transition-shadow"
                suppressHydrationWarning
              />
            </div>
          )}
          {showErrorService && (
            <span className="text-[11px] text-red-600 font-medium block">Pilih jasa.</span>
          )}
        </div>
      </td>

      <td className="px-4 py-3.5 text-center">
        {row.product_service_id ? (
          <span className="inline-block px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#eef4ff] text-[#19376d] whitespace-nowrap">
            {row.unit || "Paket"}
          </span>
        ) : (
          <span className="inline-block px-3 py-1 rounded-lg text-xs font-semibold bg-[#f0f4fa] text-slate-400 whitespace-nowrap">
            -
          </span>
        )}
      </td>

      <td className="px-4 py-3.5 text-center">
        {row.product_service_id ? (
          <div className="flex flex-col items-center">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={MAX_QTY_DIGITS}
              autoComplete="off"
              aria-label={`Jumlah jasa baris ${index + 1}`}
              value={row.quantity === 0 ? "" : String(row.quantity)}
              onKeyDown={handleQtyKeyDown}
              onChange={(e) => {
                const parsed = parseQuotationQuantityInput(e.target.value);
                onQuantityChange(index, parsed.value);
                if (parsed.wasClamped) {
                  onSetQtyHint(index, `Maks. ${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}`);
                } else if (parsed.hadInvalidChar) {
                  onSetQtyHint(index, "Hanya angka bulat");
                } else {
                  onSetQtyHint(index, null);
                }
              }}
              onBlur={() => onSetQtyHint(index, null)}
              placeholder="1"
              className={`w-18 h-9.5 text-center rounded-xl bg-white border text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[#19376d]/20 focus:border-[#19376d] outline-none transition-all ${
                showErrorQty ? "border-red-500 ring-1 ring-red-500 bg-red-50/20" : "border-slate-200"
              }`}
              suppressHydrationWarning
            />
            {showErrorQty && (
              <span className="text-[11px] text-red-600 font-medium mt-1 whitespace-nowrap">
                Isi jumlah minimal 1.
              </span>
            )}
            {!showErrorQty && qtyHint && (
              <span className="text-[10px] text-amber-600 font-medium mt-1 whitespace-nowrap">
                {qtyHint}
              </span>
            )}
          </div>
        ) : (
          <span className="inline-block px-3 py-1 rounded-lg text-xs font-semibold bg-[#f0f4fa] text-slate-400 whitespace-nowrap">
            -
          </span>
        )}
      </td>

      <td className="px-4 py-3.5 text-right whitespace-nowrap">
        {row.product_service_id && onUnitPriceChange ? (
          <div className="inline-flex flex-col items-end">
            <div
              className={`inline-flex items-center h-9.5 rounded-xl border focus-within:ring-2 focus-within:ring-[#19376d]/20 focus-within:border-[#19376d] overflow-hidden text-slate-800 ${
                showErrorPrice
                  ? "border-red-500 ring-1 ring-red-500 bg-red-50/20"
                  : "bg-white border-slate-200"
              }`}
            >
              <span className="px-2 text-[11px] font-semibold text-slate-500 bg-[#f4f7fb] h-full flex items-center border-r border-slate-200">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Harga satuan jasa baris ${index + 1}`}
                value={formatRibuan(String(row.unit_price || 0))}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
                  onUnitPriceChange(index, digits ? Number.parseInt(digits, 10) : 0);
                }}
                className="w-28 h-full px-2.5 text-right text-xs font-semibold tabular-nums bg-transparent outline-none"
                suppressHydrationWarning
              />
            </div>
            {showErrorPrice && (
              <span className="text-[11px] text-red-600 font-medium mt-1 whitespace-nowrap">
                Harga wajib &gt; Rp 0.
              </span>
            )}
          </div>
        ) : (
          <span className="font-medium text-slate-700">
            {row.product_service_id ? formatRupiah(row.unit_price) : "Rp 0"}
          </span>
        )}
      </td>

      <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
        {row.product_service_id ? formatRupiah(row.subtotal) : "Rp 0"}
      </td>

      <td className="px-3 py-3.5 text-center">
        <button
          type="button"
          onClick={() => onRemoveItem(index)}
          title="Hapus baris jasa"
          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer inline-flex items-center justify-center"
          aria-label="Hapus baris jasa"
          suppressHydrationWarning
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </td>
    </tr>
  );
}
