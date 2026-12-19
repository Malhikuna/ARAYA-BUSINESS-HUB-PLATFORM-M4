"use client";

import React, { useState } from "react";
import { Wrench, Trash2, Plus } from "lucide-react";
import { ProductItem } from "@/types/product";
import { QuotationFormItem } from "@/types/quotation";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { SelectDropdown } from "@/components/common/SelectDropdown";
import {
  MAX_QUOTATION_ITEM_QUANTITY,
  parseQuotationQuantityInput,
} from "@/lib/quotation-form-validation";

const MAX_QTY_DIGITS = String(MAX_QUOTATION_ITEM_QUANTITY).length;
const ALLOWED_NAV_KEYS = new Set([
  "Backspace", "Delete", "Tab", "Escape", "Enter", "ArrowLeft", "ArrowRight", "Home", "End",
]);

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

  const handleQtyKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || ALLOWED_NAV_KEYS.has(e.key)) return;
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
      setRowQtyHint(index, "Hanya angka bulat");
      return;
    }
    const currentText = e.currentTarget.value;
    const selectionLen = (e.currentTarget.selectionEnd ?? 0) - (e.currentTarget.selectionStart ?? 0);
    if (e.key === "0" && (currentText === "" || selectionLen === currentText.length)) {
      e.preventDefault();
      setRowQtyHint(index, "Minimal 1");
      return;
    }
    if (currentText.length >= MAX_QTY_DIGITS && selectionLen === 0) {
      e.preventDefault();
      setRowQtyHint(index, `Maks. ${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}`);
      return;
    }
    setRowQtyHint(index, null);
  };

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-xs space-y-4">
      {/* Header Card */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-[#19376d]" />
          <h2 className="text-sm font-bold text-slate-900">Rincian jasa penawaran</h2>
        </div>
        <span className="text-xs text-slate-400 font-normal">
          Hanya layanan jasa aktif yang dapat dipilih
        </span>
      </div>

      {/* Tabel Rincian Jasa */}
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
                items.map((row, idx) => {
                  const isServiceUnselected = !row.product_service_id;
                  const isQtyInvalid = row.quantity <= 0;
                  const isPriceInvalid =
                    Boolean(row.product_service_id) &&
                    (!Number.isFinite(row.unit_price) || row.unit_price <= 0);
                  const showErrorService = hasAttemptedSubmit && isServiceUnselected;
                  const showErrorQty = hasAttemptedSubmit && isQtyInvalid;
                  const showErrorPrice = hasAttemptedSubmit && isPriceInvalid;

                  return (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors align-top">
                      {/* 1. Kolom Jasa: Dropdown selalu bisa diganti langsung tanpa perlu hapus baris */}
                      <td className="px-4 py-3.5 min-w-70 sm:min-w-85">
                        <div className="space-y-1.5">
                          <SelectDropdown
                            ariaLabel={`Pilih jasa baris ${idx + 1}`}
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
                            onChange={(nextId) => onProductChange(idx, nextId)}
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
                                value={row.description || ""}
                                onChange={(e) => onDescriptionChange(idx, e.target.value)}
                                placeholder="Tambahkan deskripsi atau rincian layanan..."
                                className="w-full text-xs placeholder:text-slate-400 bg-transparent outline-none pb-0.5 focus:shadow-[inset_0_-1px_0_0_#19376d] transition-shadow"
                                suppressHydrationWarning
                              />
                            </div>
                          )}
                          {showErrorService && (
                            <span className="text-[11px] text-red-600 font-medium block">
                              Pilih jasa.
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Kolom Satuan */}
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

                      {/* 3. Kolom Jumlah */}
                      <td className="px-4 py-3.5 text-center">
                        {row.product_service_id ? (
                          <div className="flex flex-col items-center">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={MAX_QTY_DIGITS}
                              autoComplete="off"
                              aria-label={`Jumlah jasa baris ${idx + 1}`}
                              value={row.quantity === 0 ? "" : String(row.quantity)}
                              onKeyDown={(e) => handleQtyKeyDown(idx, e)}
                              onChange={(e) => {
                                const parsed = parseQuotationQuantityInput(e.target.value);
                                onQuantityChange(idx, parsed.value);
                                if (parsed.wasClamped) {
                                  setRowQtyHint(idx, `Maks. ${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}`);
                                } else if (parsed.hadInvalidChar) {
                                  setRowQtyHint(idx, "Hanya angka bulat");
                                } else {
                                  setRowQtyHint(idx, null);
                                }
                              }}
                              onBlur={() => setRowQtyHint(idx, null)}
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
                            {!showErrorQty && qtyHints[idx] && (
                              <span className="text-[10px] text-amber-600 font-medium mt-1 whitespace-nowrap">
                                {qtyHints[idx]}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block px-3 py-1 rounded-lg text-xs font-semibold bg-[#f0f4fa] text-slate-400 whitespace-nowrap">
                            -
                          </span>
                        )}
                      </td>

                      {/* 4. Kolom Harga Satuan (dapat disesuaikan sesuai hasil negosiasi — UC-04) */}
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
                                aria-label={`Harga satuan jasa baris ${idx + 1}`}
                                value={formatRibuan(String(row.unit_price || 0))}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
                                  onUnitPriceChange(idx, digits ? Number.parseInt(digits, 10) : 0);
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

                      {/* 5. Kolom Subtotal */}
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {row.product_service_id ? formatRupiah(row.subtotal) : "Rp 0"}
                      </td>

                      {/* 6. Kolom Hapus */}
                      <td className="px-3 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(idx)}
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
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Tombol Tambah Jasa */}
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
