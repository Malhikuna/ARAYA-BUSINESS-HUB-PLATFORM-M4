"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Hourglass,
  Mail,
  Phone,
  Receipt,
  RefreshCw,
} from "lucide-react";
import { InvoiceRecord } from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import {
  formatDateId,
  formatDateTimeWib,
  formatDueTermLabel,
  formatTimeWib,
  getEntityInitials,
  getTodayWibIsoDate,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
} from "@/lib/invoice-order-helpers";

const emptySubscribe = () => () => {};
const getServerTodayIso = () => "";

export interface InvoiceDetailBodyProps {
  invoice: InvoiceRecord;
  canViewQuotation?: boolean;
}

/**
 * Kolom utama detail invoice (8 kolom): informasi pelanggan & penagihan,
 * rincian item tagihan (termasuk diskon bila ada, tanpa PPN), serta status order.
 */
export function InvoiceDetailBody({ invoice, canViewQuotation = true }: InvoiceDetailBodyProps) {
  const todayWib = useSyncExternalStore(emptySubscribe, getTodayWibIsoDate, getServerTodayIso);
  const isPaid = normalizeInvoiceStatus(invoice.status) === "PAID";
  const overdue = isInvoiceOverdue(invoice, todayWib);
  const formattedPhone = invoice.customer_phone
    ? normalizeInitialIndonesianPhone(invoice.customer_phone)
    : "";
  const initials = getEntityInitials(invoice.customer_name);
  const hasDiscount = (invoice.discount_amount ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* Kartu 1: Informasi pelanggan & penagihan */}
      <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <Receipt className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-heading font-bold text-slate-900">
              Informasi pelanggan &amp; penagihan
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#f0f4fa] text-slate-600 text-[11px] font-semibold">
            {invoice.partner_category}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-6 bg-[#f7f9fc] rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <span className="text-[11px] font-medium text-slate-500 block">Ditagihkan kepada</span>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#e2edff] text-[#19376d] font-heading font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 text-sm truncate">{invoice.customer_name}</p>
                  {formattedPhone && (
                    <p className="text-xs text-slate-600 inline-flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{formattedPhone}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
            {invoice.customer_email && (
              <div className="pt-2.5 border-t border-slate-200/70 flex items-start gap-1.5 text-xs text-slate-600 min-w-0">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-all line-clamp-2 leading-snug" title={invoice.customer_email}>
                  {invoice.customer_email}
                </span>
              </div>
            )}
          </div>

          <div className="md:col-span-6 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#f7f9fc] rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] text-slate-500 block">Tanggal invoice</span>
                <p className="font-bold text-slate-900 text-xs sm:text-sm">
                  {formatDateId(invoice.invoice_date)}
                </p>
                <span className="text-[11px] text-slate-500 block">
                  {formatTimeWib(invoice.created_at)}
                </span>
              </div>

              <div
                className={`rounded-xl p-3.5 space-y-1 ${
                  isPaid ? "bg-emerald-50/70" : overdue ? "bg-rose-50/70" : "bg-amber-50/70"
                }`}
              >
                <span
                  className={`text-[11px] font-medium block ${
                    isPaid ? "text-emerald-700" : overdue ? "text-rose-700" : "text-amber-800"
                  }`}
                >
                  Jatuh tempo
                </span>
                <p className="font-bold text-slate-900 text-xs sm:text-sm">
                  {formatDateId(invoice.due_date)}
                </p>
                {overdue ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                    <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Lewat jatuh tempo</span>
                  </span>
                ) : (
                  <span
                    className={`text-[11px] font-medium block ${
                      isPaid ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {isPaid
                      ? "Telah dilunasi"
                      : formatDueTermLabel(invoice.invoice_date, invoice.due_date)}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-[#f7f9fc] rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 block">
                  {invoice.quotation_number ? "Rujukan penawaran" : "Sumber transaksi"}
                </span>
                <p className="font-mono font-bold text-[#19376d] text-xs sm:text-sm truncate mt-0.5">
                  {invoice.quotation_number || "Checkout Katalog"}
                </p>
              </div>
              {invoice.quotation_number && canViewQuotation && (
                <Link
                  href={`/penawaran/lihat/${encodeURIComponent(
                    invoice.quotation_id || invoice.quotation_number
                  )}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors shrink-0"
                >
                  <span>Lihat penawaran</span>
                  <ExternalLink className="w-3 h-3 text-[#19376d]" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Kartu 2: Rincian tagihan */}
      <section className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-heading font-bold text-slate-900">
              Rincian tagihan
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {invoice.items.length} item terdaftar
          </span>
        </div>

        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-145 text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f4f7fb] text-slate-600 font-semibold border-b border-slate-200/70 whitespace-nowrap">
                <th scope="col" className="px-5 sm:px-6 py-3">Deskripsi item</th>
                <th scope="col" className="px-4 py-3 text-center">Kuantitas</th>
                <th scope="col" className="px-4 py-3 text-right">Harga satuan</th>
                <th scope="col" className="px-5 sm:px-6 py-3 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 sm:px-6 py-4 align-top">
                    <div className="font-bold text-slate-900">{item.name}</div>
                    {item.description && (
                      <div className="text-[11px] text-slate-500 mt-1 leading-relaxed max-w-md">
                        {item.description}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 text-center font-semibold text-slate-800 whitespace-nowrap align-top">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="px-4 py-4 text-right text-slate-700 whitespace-nowrap align-top">
                    {formatRupiah(item.unit_price_decimal ?? item.unit_price)}
                  </td>
                  <td className="px-5 sm:px-6 py-4 text-right font-bold text-slate-900 whitespace-nowrap align-top">
                    {formatRupiah(item.subtotal_decimal ?? item.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-5 sm:p-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
          {invoice.notes ? (
            <div className="sm:col-span-6 bg-[#f7f9fc] rounded-xl p-4 space-y-1.5 text-xs">
              <span className="font-semibold text-slate-700 block">Catatan</span>
              <p className="text-slate-600 leading-relaxed">{invoice.notes}</p>
            </div>
          ) : null}

          <div
            className={`${
              invoice.notes ? "sm:col-span-6" : "sm:col-start-7 sm:col-span-6"
            } bg-[#f8fafc] border border-slate-100 rounded-xl p-4 space-y-2.5 text-xs`}
          >
            <div className="flex items-center justify-between gap-3 text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-800 whitespace-nowrap">
                {formatRupiah(invoice.subtotal_decimal ?? invoice.subtotal)}
              </span>
            </div>
            {hasDiscount && (
              <div className="flex items-center justify-between gap-3 text-emerald-700">
                <span>Diskon</span>
                <span className="font-semibold whitespace-nowrap">
                  - {formatRupiah(invoice.discount_decimal ?? invoice.discount_amount)}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3 pt-2.5 border-t border-slate-200/80">
              <span className="font-bold text-slate-900">Total tagihan</span>
              <span className="text-lg sm:text-xl font-heading font-bold text-[#19376d] whitespace-nowrap">
                {formatRupiah(invoice.total_decimal ?? invoice.total_amount)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Kartu 3: Informasi pembuatan order */}
      {isPaid ? (
        <section className="bg-white rounded-2xl p-5 border border-emerald-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-heading font-bold text-slate-900">Order telah terbentuk</h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                  Lunas
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Dibayar pada {formatDateTimeWib(invoice.paid_at)} · {invoice.payment_method || "Midtrans"}
              </p>
            </div>
          </div>
          {invoice.order_id && (
            <Link
              href={`/order/lihat/${encodeURIComponent(invoice.order_id)}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-colors shrink-0"
            >
              <span>Lihat order {invoice.order_number || invoice.order_id}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}
        </section>
      ) : (
        <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#eef4ff] text-[#19376d] flex items-center justify-center shrink-0">
            <Hourglass className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-heading font-bold text-slate-900">Informasi pembuatan order</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                Menunggu pelunasan
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Order akan dibuat otomatis setelah pembayaran invoice terverifikasi lunas melalui
              Midtrans. Belum ada order aktif yang diterbitkan untuk tagihan ini.
            </p>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#19376d] pt-0.5">
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sinkronisasi otomatis aktif melalui Midtrans</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
