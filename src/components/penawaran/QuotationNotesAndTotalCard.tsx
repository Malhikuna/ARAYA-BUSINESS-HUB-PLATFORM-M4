"use client";

import React from "react";
import { FileText } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { MAX_QUOTATION_NOTES_LENGTH } from "@/lib/quotation-form-validation";

export interface QuotationNotesAndTotalCardProps {
  notes: string;
  subtotal: number;
  discountAmount?: number;
  totalAmount: number;
  onNotesChange: (val: string) => void;
}

/**
 * Helper ukuran font responsif untuk nominal penawaran besar (ratusan juta, miliaran, triliunan).
 */
function getTotalFontSize(amount: number): string {
  if (amount >= 1_000_000_000_000) return "text-xs sm:text-sm";
  if (amount >= 1_000_000_000) return "text-sm sm:text-base";
  if (amount >= 100_000_000) return "text-base sm:text-lg";
  return "text-lg sm:text-xl";
}

/**
 * Card Catatan untuk Customer dan Box Ringkasan Penawaran (Subtotal, Diskon jika ada, & Total tanpa PPN — PRD v4.2).
 */
export function QuotationNotesAndTotalCard({
  notes,
  subtotal,
  discountAmount = 0,
  totalAmount,
  onNotesChange,
}: QuotationNotesAndTotalCardProps) {
  return (
    <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-xs space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
        <FileText className="w-4 h-4 text-[#19376d]" />
        <h2 className="text-sm font-bold text-slate-900">Catatan untuk customer</h2>
      </div>

      <div className="space-y-4">
        <div className="space-y-2 text-slate-800">
          <div className="rounded-xl bg-[#f8fafc] border border-slate-200 focus-within:ring-2 focus-within:ring-[#19376d]/20 overflow-hidden transition-all">
            <textarea
              id="quotation-notes"
              rows={3}
              maxLength={MAX_QUOTATION_NOTES_LENGTH}
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="Tambahkan catatan khusus untuk customer pada dokumen penawaran..."
              className="w-full block p-3.5 rounded-xl text-xs placeholder:text-slate-400 focus:bg-white focus:shadow-[inset_0_0_0_1px_#19376d] outline-none transition-all resize-none min-h-24"
              suppressHydrationWarning
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
            <p>Catatan ini akan tercantum di lembar penawaran resmi.</p>
            <span className="tabular-nums shrink-0">
              {notes.length}/{MAX_QUOTATION_NOTES_LENGTH}
            </span>
          </div>
        </div>

        {/* Box Ringkasan Penawaran: Total = Subtotal - Diskon (tanpa PPN sesuai PRD v4.2) */}
        <div className="w-full bg-[#f0f4fa] rounded-2xl p-4 sm:p-5 space-y-3 border border-blue-100/60 shadow-2xs overflow-hidden">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
            <span className="shrink-0">Subtotal</span>
            <span
              className="font-semibold text-slate-900 text-right tabular-nums min-w-0 truncate"
              title={formatRupiah(subtotal)}
            >
              {formatRupiah(subtotal)}
            </span>
          </div>

          {discountAmount > 0 && (
            <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
              <span className="shrink-0">Diskon</span>
              <span className="font-semibold text-emerald-700 text-right tabular-nums min-w-0 truncate">
                - {formatRupiah(discountAmount)}
              </span>
            </div>
          )}

          <div className="pt-2.5 border-t border-slate-200/80 flex items-center justify-between gap-4">
            <span className="text-xs sm:text-sm font-bold text-slate-900 shrink-0 uppercase tracking-wider">
              Total
            </span>
            <span
              className={`font-heading font-bold text-[#19376d] text-right tabular-nums min-w-0 truncate ${getTotalFontSize(
                totalAmount
              )}`}
              title={formatRupiah(totalAmount)}
            >
              {formatRupiah(totalAmount)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
