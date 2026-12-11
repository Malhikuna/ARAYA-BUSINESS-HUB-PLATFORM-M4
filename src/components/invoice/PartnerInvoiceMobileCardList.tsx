"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Calendar, QrCode, User } from "lucide-react";
import { InvoiceRecord } from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import {
  formatDateId,
  isInvoiceOverdue,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";

export interface PartnerInvoiceMobileCardListProps {
  invoices: InvoiceRecord[];
  todayWib: string;
  onCopyTrackingCode: (e: React.MouseEvent, code: string) => void;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) untuk Daftar Invoice Partner
 * (Partner Produk & Partner Jasa) agar nominal, jatuh tempo, dan kode lacak mudah dibaca.
 */
export function PartnerInvoiceMobileCardList({
  invoices,
  todayWib,
  onCopyTrackingCode,
}: PartnerInvoiceMobileCardListProps) {
  const router = useRouter();

  if (invoices.length === 0) {
    return (
      <div className="md:hidden px-5 py-12 text-center text-slate-400 text-xs">
        Tidak ada invoice yang sesuai dengan filter.
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-slate-100">
      {invoices.map((inv) => {
        const trackingCode = resolveTrackingCode(inv.tracking_code);
        const detailHref = `/invoice/lihat/${encodeURIComponent(inv.id)}`;
        const overdue = isInvoiceOverdue(inv, todayWib);

        return (
          <div
            key={inv.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail invoice ${inv.invoice_number}`}
            onClick={() => router.push(detailHref)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(detailHref);
              }
            }}
            className="p-4 space-y-3 hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer"
          >
            {/* Baris Atas: Nomor Invoice + Status */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-mono font-bold text-xs text-[#19376d] truncate">
                  {inv.invoice_number}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{inv.title}</p>
                {inv.order_number && (
                  <p className="text-[10px] font-mono font-semibold text-[#0e7490] mt-0.5">
                    Order: {inv.order_number}
                  </p>
                )}
              </div>
              <div className="shrink-0">
                <InvoiceStatusBadge status={inv.status} compact />
              </div>
            </div>

            {/* Total Nominal + Pelanggan */}
            <div className="space-y-1">
              <div className="font-heading font-bold text-sm text-slate-900 tabular-nums">
                {formatRupiah(inv.total_decimal ?? inv.total_amount)}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 min-w-0">
                <User aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{inv.customer_name}</span>
              </div>
            </div>

            {/* Jatuh Tempo + Kode Lacak */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600 flex-wrap">
                <Calendar aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Jatuh tempo: {formatDateId(inv.due_date)}</span>
                {overdue && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 font-semibold text-[10px]">
                    Lewat jatuh tempo
                  </span>
                )}
              </div>

              {trackingCode ? (
                <button
                  type="button"
                  onClick={(e) => onCopyTrackingCode(e, trackingCode)}
                  onKeyDown={(e) => e.stopPropagation()}
                  aria-label={`Salin kode lacak ${trackingCode}`}
                  title="Salin kode lacak"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f0f4fa] hover:bg-[#e2edff] text-[#19376d] font-mono text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                  suppressHydrationWarning
                >
                  <QrCode className="w-3.5 h-3.5 text-[#0e7490] shrink-0" aria-hidden="true" />
                  <span>{trackingCode}</span>
                </button>
              ) : null}
            </div>

            {/* Petunjuk Ketuk */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span>Ketuk kartu untuk melihat rincian</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
