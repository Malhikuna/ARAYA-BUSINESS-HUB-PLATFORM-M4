"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCheck,
  Copy,
  History,
  MessageCircle,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { InvoiceRecord } from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import {
  buildM5TrackUrl,
  FALLBACK_TRACK_INSTRUCTION,
  formatDateId,
  formatDateTimeWib,
  formatTimeWib,
  normalizeInvoiceStatus,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";

export interface InvoiceDetailSidebarProps {
  invoice: InvoiceRecord;
  isSendingWa?: boolean;
  canSendWa?: boolean;
  onCopyTrackingCode: (code: string) => void;
  onSendWhatsApp: () => void;
}

/**
 * Kolom samping detail invoice (4 kolom): kode lacak 8 digit pelanggan,
 * pratinjau pesan WhatsApp resmi invoice, dan riwayat status pembayaran.
 */
export function InvoiceDetailSidebar({
  invoice,
  isSendingWa = false,
  canSendWa = true,
  onCopyTrackingCode,
  onSendWhatsApp,
}: InvoiceDetailSidebarProps) {
  const [copied, setCopied] = useState(false);
  const isPaid = normalizeInvoiceStatus(invoice.status) === "PAID";
  const trackingCode = resolveTrackingCode(invoice.tracking_code);
  const trackUrl = trackingCode ? buildM5TrackUrl(trackingCode) : null;

  const handleCopy = async () => {
    if (!trackingCode) return;
    try {
      await navigator.clipboard.writeText(trackingCode);
    } catch {
      /* fallback ke toast */
    }
    setCopied(true);
    onCopyTrackingCode(trackingCode);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Kartu 1: Kode lacak pesanan */}
      <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-heading font-bold text-slate-900">Kode lacak pesanan</h2>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Pelanggan memakai kode ini di halaman Lacak pesanan untuk memantau status dan membayar
          tagihan.
        </p>

        <div className="bg-[#f4f7fb] border border-slate-200/80 rounded-xl p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 block">Kode akses pelanggan</span>
            <span className="font-mono text-xl font-bold tracking-[0.14em] text-[#19376d] block mt-0.5">
              {trackingCode || "Belum tersedia"}
            </span>
          </div>
          <button
            type="button"
            disabled={!trackingCode}
            onClick={() => void handleCopy()}
            aria-label={trackingCode ? `Salin kode lacak ${trackingCode}` : "Kode lacak belum tersedia"}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            suppressHydrationWarning
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>

        <div className="bg-[#f8fafc] rounded-lg px-3 py-2 flex items-center gap-2 text-[11px] text-slate-600">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0e7490] shrink-0" aria-hidden="true" />
          <span>Bisa dilacak oleh pelanggan tanpa login di halaman Lacak pesanan.</span>
        </div>
      </section>

      {/* Kartu 2: Pesan WhatsApp pelanggan */}
      <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#0e7490] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-heading font-bold text-slate-900">
              Pesan WhatsApp pelanggan
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Format pesan resmi yang siap dikirim langsung ke kontak WhatsApp pemesan.
          </p>
        </div>

        <div className="bg-[#f4f9f5] border border-emerald-200/70 rounded-xl p-4 text-xs text-slate-800 leading-relaxed space-y-2.5">
          <p>
            Halo <strong>{invoice.customer_name}</strong>, berikut invoice dari{" "}
            {invoice.partner_name}:
          </p>

          <div className="bg-white rounded-lg p-3 border border-slate-100 space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">No. Invoice</span>
              <strong className="font-mono text-slate-900">{invoice.invoice_number}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Total</span>
              <strong className="text-slate-900">
                {formatRupiah(invoice.total_decimal ?? invoice.total_amount)}
              </strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Kode Lacak</span>
              <strong className="font-mono text-[#19376d]">{trackingCode || "-"}</strong>
            </div>
          </div>

          {trackUrl ? (
            <div className="space-y-0.5">
              <p>Bayar dan lacak pesanan Anda di:</p>
              <p className="text-[#0e7490] font-semibold underline break-all">{trackUrl}</p>
            </div>
          ) : (
            <p>{FALLBACK_TRACK_INSTRUCTION}</p>
          )}

          <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400 pt-0.5">
            <span>{formatTimeWib(invoice.created_at)}</span>
            <CheckCheck className="w-3.5 h-3.5 text-[#0e7490]" aria-hidden="true" />
          </div>
        </div>

        <button
          type="button"
          disabled={isSendingWa || !canSendWa}
          onClick={onSendWhatsApp}
          className="w-full h-10 rounded-xl bg-[#0e7490] hover:bg-[#0c6077] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          suppressHydrationWarning
        >
          <MessageCircle className="w-4 h-4" aria-hidden="true" />
          <span>{isSendingWa ? "Menyiapkan WhatsApp..." : "Kirim invoice ke WhatsApp"}</span>
        </button>
      </section>

      {/* Kartu 3: Riwayat aktivitas & status */}
      <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#19376d] shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-heading font-bold text-slate-900">
            Riwayat aktivitas &amp; status
          </h2>
        </div>

        <ol className="relative border-l-2 border-slate-200 ml-2 pl-4 space-y-4 text-xs">
          {isPaid ? (
            <li className="relative">
              <span
                className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-4 ring-white absolute -left-[22px] top-1"
                aria-hidden="true"
              />
              <p className="font-bold text-slate-900">Invoice lunas via Midtrans</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {formatDateTimeWib(invoice.paid_at)}
              </p>
              <p className="text-[11px] text-slate-500">
                Metode: {invoice.payment_method || "Midtrans"}
              </p>
            </li>
          ) : (
            <li className="relative">
              <span
                className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-4 ring-white absolute -left-[22px] top-1"
                aria-hidden="true"
              />
              <p className="font-bold text-slate-900">Menunggu pembayaran Midtrans</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Virtual Account &amp; QRIS siap dibayar
              </p>
              <p className="text-[11px] text-slate-500">
                Jatuh tempo: {formatDateId(invoice.due_date)}
              </p>
            </li>
          )}

          <li className="relative">
            <span
              className="w-2.5 h-2.5 rounded-full bg-[#19376d] ring-4 ring-white absolute -left-[22px] top-1"
              aria-hidden="true"
            />
            <p className="font-bold text-slate-900">
              Invoice {invoice.invoice_number} diterbitkan
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {formatDateTimeWib(invoice.created_at)}
            </p>
            <p className="text-[11px] text-slate-500">Status awal: Belum lunas</p>
          </li>
        </ol>

        <div className="bg-[#f8fafc] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500">Metode pembayaran</span>
          <span className="font-bold text-slate-800 text-right">
            {isPaid ? invoice.payment_method || "Midtrans" : "Belum dibayar"}
          </span>
        </div>
      </section>
    </div>
  );
}
