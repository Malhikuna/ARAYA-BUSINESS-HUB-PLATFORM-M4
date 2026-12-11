"use client";

import React from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Lock,
  Play,
  QrCode,
} from "lucide-react";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";
import { OrderProgressStepper, OrderStatusBadge } from "@/components/order/OrderProgressStepper";
import { OrderRecord, OrderStatus } from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import {
  evaluateOrderProcessGuard,
  formatDateTimeWib,
  getOrderStatusLabel,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";

export interface OrderDetailBodyProps {
  order: OrderRecord;
  onSelectNextStatus: (nextStatus: OrderStatus) => void;
  onCopyTrackingCode: (code: string) => void;
}

export function OrderDetailBody({
  order,
  onSelectNextStatus,
  onCopyTrackingCode,
}: OrderDetailBodyProps) {
  const guard = evaluateOrderProcessGuard(order);
  const trackingCode = resolveTrackingCode(
    order.tracking_code,
    order.invoice_number || order.order_number
  );

  return (
    <>
      {/* Header Order & Aksi Partner (Guard U-01 & BR-09) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-heading font-bold text-slate-900">
              {order.order_number}
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-xs text-slate-500">
            {order.title} | {order.customer_name}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {guard.isFinal ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={guard.reason || undefined}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-slate-100 text-slate-400 border border-slate-200 text-xs font-semibold cursor-not-allowed"
              suppressHydrationWarning
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Order selesai (Final)</span>
            </button>
          ) : guard.canProcess ? (
            <button
              type="button"
              onClick={() => onSelectNextStatus("diproses")}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              suppressHydrationWarning
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Proses order</span>
            </button>
          ) : guard.canComplete ? (
            <button
              type="button"
              onClick={() => onSelectNextStatus("selesai")}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#0e7490] hover:bg-[#0c6077] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              suppressHydrationWarning
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Selesaikan order</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Keterangan Final BR-09 */}
      {guard.isFinal && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{guard.reason}</p>
        </div>
      )}

      {/* Komponen Progres Order (PRO-67) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Progres pengerjaan pesanan</h2>
          <span className="text-xs text-slate-500">Status: {getOrderStatusLabel(order.status)}</span>
        </div>
        <OrderProgressStepper
          currentStatus={order.status}
          statusUpdatedAt={order.status_updated_at}
          timeline={order.timeline}
        />
      </div>

      {/* Grid 2 Kolom: Rincian Item & Riwayat + Invoice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Rincian pesanan</h2>
            <span className="font-heading font-bold text-sm text-[#19376d]">
              {formatRupiah(order.total_amount)}
            </span>
          </div>
          <div className="w-full overflow-x-auto custom-scrollbar">
            <table className="w-full min-w-120 text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f4f7fb] text-slate-700 font-semibold border-b border-slate-200/70">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-4 py-3 text-center">Jumlah</th>
                  <th className="px-5 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{item.name}</div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center font-semibold text-slate-700">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="font-bold text-slate-900">Invoice terkait</span>
              <InvoiceStatusBadge status={order.invoice_status} compact />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Nomor invoice</span>
              <Link
                href={`/invoice/lihat/${encodeURIComponent(order.invoice_id)}`}
                className="inline-flex items-center gap-1 font-mono font-bold text-[#0e7490] hover:underline"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{order.invoice_number}</span>
              </Link>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Kode lacak</span>
              <button
                type="button"
                onClick={() => onCopyTrackingCode(trackingCode)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f0f4fa] hover:bg-[#e2edff] text-[#19376d] font-mono font-bold cursor-pointer transition-colors"
                suppressHydrationWarning
              >
                <QrCode className="w-3.5 h-3.5 text-[#0e7490]" aria-hidden="true" />
                <span>{trackingCode}</span>
                <Copy className="w-3 h-3 text-slate-400" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Partner penyedia</span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                <Building2 className="w-3.5 h-3.5 text-[#19376d]" />
                <span>{order.partner_name}</span>
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              Riwayat status
            </h2>
            <div className="space-y-3.5">
              {[...order.timeline].reverse().map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#19376d] mt-1 shrink-0" />
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="font-bold text-slate-900">{entry.title}</div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{entry.description}</p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {formatDateTimeWib(entry.timestamp)} | {entry.actor_label}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
