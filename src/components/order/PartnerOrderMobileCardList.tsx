"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Clock, QrCode, Receipt, User } from "lucide-react";
import { OrderRecord } from "@/types/invoice-order";
import {
  formatDateId,
  formatDateTimeWib,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";
import { OrderStatusBadge } from "@/components/order/OrderProgressStepper";

export interface PartnerOrderMobileCardListProps {
  orders: OrderRecord[];
  onCopyTrackingCode: (e: React.MouseEvent, code: string) => void;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) untuk Daftar Order Partner
 * (Partner Produk & Partner Jasa) agar progres order, invoice, dan kode lacak terbaca jelas.
 */
export function PartnerOrderMobileCardList({
  orders,
  onCopyTrackingCode,
}: PartnerOrderMobileCardListProps) {
  const router = useRouter();

  if (orders.length === 0) {
    return (
      <div className="md:hidden px-5 py-12 text-center text-slate-400 text-xs">
        Tidak ada data order yang sesuai dengan pencarian atau filter.
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-slate-100">
      {orders.map((ord) => {
        const trackingCode = resolveTrackingCode(ord.tracking_code);
        const detailHref = `/order/lihat/${encodeURIComponent(ord.id)}`;

        return (
          <div
            key={ord.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail order ${ord.order_number}`}
            onClick={() => router.push(detailHref)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(detailHref);
              }
            }}
            className="p-4 space-y-3 hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer"
          >
            {/* Baris Atas: Nomor Order + Status Order */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-mono font-bold text-xs text-[#19376d] truncate">
                  {ord.order_number}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatDateId(ord.created_at)}
                </div>
              </div>
              <div className="shrink-0">
                <OrderStatusBadge status={ord.status} compact />
              </div>
            </div>

            {/* Pelanggan & Judul Layanan/Produk */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 min-w-0">
                <User aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{ord.customer_name}</span>
              </div>
              <p className="text-xs text-slate-600 line-clamp-2 leading-snug">{ord.title}</p>
            </div>

            {/* Info Invoice & Kode Lacak */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 min-w-0 flex-wrap">
                  <Receipt aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono text-xs font-semibold text-slate-700">
                    {ord.invoice_number}
                  </span>
                  <InvoiceStatusBadge status={ord.invoice_status} compact />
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

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Clock aria-hidden="true" className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Diperbarui: {formatDateTimeWib(ord.status_updated_at)}</span>
              </div>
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
