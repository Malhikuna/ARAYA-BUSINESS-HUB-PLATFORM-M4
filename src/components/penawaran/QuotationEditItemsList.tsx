"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { QuotationLineItem } from "@/types/quotation";
import { ProductItem } from "@/types/product";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { SelectDropdown } from "@/components/common/SelectDropdown";

export interface QuotationEditItemsListProps {
  items: QuotationLineItem[];
  availableServices?: ProductItem[];
  totalAmount: number;
  canEdit: boolean;
  onQuantityChange: (index: number, raw: string) => void;
  onPriceChange: (index: number, raw: string) => void;
  onAddItem?: (serviceId: string) => void;
  onRemoveItem?: (index: number) => void;
}

/**
 * Daftar editor item jasa, jumlah, & harga satuan pada modal revisi penawaran (PUT /quotations/[id]).
 * Harga satuan dapat disesuaikan untuk negosiasi tanpa mengubah harga katalog.
 */
export function QuotationEditItemsList({
  items,
  availableServices = [],
  totalAmount,
  canEdit,
  onQuantityChange,
  onPriceChange,
  onAddItem,
  onRemoveItem,
}: QuotationEditItemsListProps) {
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const activeServices = availableServices.filter(
    (svc) => svc.category === "Jasa" && svc.status === "Aktif"
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-slate-700">Rincian Item &amp; Harga Satuan</span>
        <span className="text-[11px] text-slate-400">Harga katalog tidak ikut berubah</span>
      </div>
      <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {items.map((it, idx) => (
          <div
            key={it.id || idx}
            className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 truncate">{it.name}</div>
              <div className="text-[11px] text-slate-500">
                Subtotal: {formatRupiah(it.subtotal)}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                inputMode="numeric"
                disabled={!canEdit}
                aria-label={`Jumlah ${it.name}`}
                value={String(it.quantity)}
                onChange={(e) => onQuantityChange(idx, e.target.value)}
                className="w-14 h-8 px-2 text-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                suppressHydrationWarning
              />
              <div className="flex items-center h-8 rounded-lg border border-slate-200 bg-white overflow-hidden">
                <span className="px-2 text-[11px] font-semibold text-slate-500 bg-slate-50 border-r border-slate-200 h-full flex items-center">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!canEdit}
                  aria-label={`Harga satuan ${it.name}`}
                  value={formatRibuan(String(it.unit_price || 0))}
                  onChange={(e) => onPriceChange(idx, e.target.value)}
                  className="w-26 h-full px-2 text-right text-xs font-semibold text-slate-800 outline-none disabled:bg-slate-100"
                  suppressHydrationWarning
                />
              </div>
              {canEdit && onRemoveItem && items.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveItem(idx)}
                  aria-label={`Hapus item ${it.name}`}
                  title="Hapus item jasa"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  suppressHydrationWarning
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {canEdit && onAddItem && activeServices.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <div className="flex-1 min-w-0">
            <SelectDropdown
              ariaLabel="Pilih jasa aktif untuk ditambahkan"
              value={selectedServiceId}
              placeholder="Tambah jasa aktif ke penawaran..."
              options={[
                { value: "", label: "Tambah jasa aktif ke penawaran..." },
                ...activeServices.map((svc) => ({ value: svc.id, label: svc.name })),
              ]}
              onChange={setSelectedServiceId}
              triggerClassName="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:ring-1 focus:ring-[#19376d] cursor-pointer"
            />
          </div>
          <button
            type="button"
            disabled={!selectedServiceId}
            onClick={() => {
              if (!selectedServiceId) return;
              onAddItem(selectedServiceId);
              setSelectedServiceId("");
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
              selectedServiceId
                ? "bg-[#eef4ff] hover:bg-[#dbeafe] text-[#19376d] cursor-pointer"
                : "bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
            suppressHydrationWarning
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah jasa</span>
          </button>
        </div>
      )}

      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f0f4fa] text-xs">
        <span className="font-semibold text-slate-700">Total Penawaran</span>
        <span className="font-bold text-[#19376d] tabular-nums">{formatRupiah(totalAmount)}</span>
      </div>
    </div>
  );
}
