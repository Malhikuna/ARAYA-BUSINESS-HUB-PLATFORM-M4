"use client";

import React, { useState } from "react";
import { Wrench, Plus } from "lucide-react";
import { ProductItem } from "@/types/product";
import { QuotationFormItem } from "@/types/quotation";
import { QuotationItemTableRow } from "@/components/penawaran/QuotationItemTableRow";

export interface QuotationItemTableProps {
  items: QuotationFormItem[];
  availableProducts: ProductItem[];
  hasAttemptedSubmit?: boolean;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onProductChange: (index: number, productId: string) => void;
  onDescriptionChange: (index: number, description: string) => void;
  onQuantityChange: (index: number, quantity: number) => void;
  onUnitPriceChange?: (index: number, unitPrice: number) => void;
}

/**
 * Card Rincian Jasa Penawaran:
 * Tabel interaktif rincian jasa, satuan, kuantitas, harga satuan (editable per nego), dan subtotal.
 */
export function QuotationItemTable({
  items,
  availableProducts,
  hasAttemptedSubmit = false,
  onAddItem,
  onRemoveItem,
  onProductChange,
  onDescriptionChange,
  onQuantityChange,
  onUnitPriceChange,
}: QuotationItemTableProps) {
  // BR-13 & UC-04: Dropdown penawaran hanya menampilkan Jasa berstatus Aktif
  const activeServices = availableProducts.filter(
    (p) => p.category === "Jasa" && p.status === "Aktif"
  );
  const [qtyHints, setQtyHints] = useState<Record<number, string>>({});
  const showEmptyError = hasAttemptedSubmit && items.length === 0;

  const setRowQtyHint = (index: number, hint: string | null) => {
    setQtyHints((prev) => {
      if (!hint) {
        if (!(index in prev)) return prev;
        const next = { ...prev };
        delete next[index];
        return next;
      }
      return { ...prev, [index]: hint };
    });
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[#19376d]" />
          <h2 className="text-sm font-bold text-slate-900">Rincian jasa penawaran</h2>
        </div>
        <span className="text-xs text-slate-400 font-normal">
          Hanya layanan jasa aktif yang dapat dipilih
        </span>
      </div>

      <div
        className={`border rounded-2xl overflow-hidden bg-white shadow-2xs ${
          showEmptyError ? "border-red-400 ring-1 ring-red-400" : "border-slate-200/90"
        }`}
      >
        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-160 sm:min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f4f7fb] text-slate-700 font-semibold border-b border-slate-200/80">
                <th scope="col" className="px-4 py-3">Jasa</th>
                <th scope="col" className="px-4 py-3 text-center w-28">Satuan</th>
                <th scope="col" className="px-4 py-3 text-center w-28">Jumlah</th>
                <th scope="col" className="px-4 py-3 text-right">Harga satuan</th>
                <th scope="col" className="px-4 py-3 text-right">Subtotal</th>
                <th scope="col" className="px-3 py-3 w-12 text-center">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    <p className={`text-xs font-semibold ${showEmptyError ? "text-red-600" : "text-slate-600"}`}>
                      {showEmptyError
                        ? "Minimal 1 item jasa aktif wajib ditambahkan sebelum menyimpan."
                        : "Belum ada rincian jasa penawaran."}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Klik &quot;Tambah jasa&quot; di bawah untuk menambahkan item jasa aktif.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => (
                  <QuotationItemTableRow
                    key={idx}
                    row={row}
                    index={idx}
                    activeServices={activeServices}
                    hasAttemptedSubmit={hasAttemptedSubmit}
                    qtyHint={qtyHints[idx]}
                    onSetQtyHint={setRowQtyHint}
                    onProductChange={onProductChange}
                    onDescriptionChange={onDescriptionChange}
                    onQuantityChange={onQuantityChange}
                    onUnitPriceChange={onUnitPriceChange}
                    onRemoveItem={onRemoveItem}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="p-3.5 bg-white border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={onAddItem}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] text-[#19376d] text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            suppressHydrationWarning
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah jasa</span>
          </button>
          <span className="text-[11px] text-slate-400 font-medium">
            {items.length} item jasa tercantum
          </span>
        </div>
      </div>
    </div>
  );
}
