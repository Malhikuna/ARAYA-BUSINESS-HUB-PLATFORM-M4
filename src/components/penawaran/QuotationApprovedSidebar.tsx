"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  ReceiptText,
} from "lucide-react";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export interface QuotationApprovedSidebarProps {
  quotation: Quotation;
  partnerName: string;
  derivedPmtId?: string;
  createdTimeLabel?: string;
  sentTimeLabel?: string;
  approvedTimeLabel?: string;
  isConvertingInvoice?: boolean;
  onCreateInvoice?: () => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
}

export function QuotationApprovedSidebar({
  quotation,
  partnerName,
  derivedPmtId,
  createdTimeLabel,
  sentTimeLabel,
  approvedTimeLabel,
  isConvertingInvoice = false,
  onCreateInvoice,
  onDownloadPdf,
  onPrint,
}: QuotationApprovedSidebarProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Riwayat aktivitas</h2>
          <span className="text-xs text-slate-400 font-medium">3 aktivitas</span>
        </div>

        <div className="relative space-y-4 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          <div className="relative pl-5 space-y-0.5 text-xs">
            <span className="absolute left-0 top-1 w-3.5 h-3.5 rounded-full bg-[#0e7490] ring-4 ring-white" />
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Disetujui customer</span>
              </span>
              {approvedTimeLabel && (
                <span className="text-[11px] text-slate-400 font-mono">{approvedTimeLabel}</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Persetujuan {quotation.customer_name} via WhatsApp telah dicatat oleh Partner
            </p>
          </div>

          <div className="relative pl-5 space-y-0.5 text-xs">
            <span className="absolute left-0 top-1 w-3.5 h-3.5 rounded-full bg-slate-400 ring-4 ring-white" />
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>Dikirim lewat WhatsApp</span>
              </span>
              {sentTimeLabel && (
                <span className="text-[11px] text-slate-400 font-mono">{sentTimeLabel}</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Penawaran dikirim ke nomor{" "}
              {normalizeInitialIndonesianPhone(quotation.customer_phone || "") || "customer"}
            </p>
          </div>

          <div className="relative pl-5 space-y-0.5 text-xs">
            <span className="absolute left-0 top-1 w-3.5 h-3.5 rounded-full bg-slate-400 ring-4 ring-white" />
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800">
                {derivedPmtId ? `Dibuat dari permintaan ${derivedPmtId}` : "Penawaran dibuat"}
              </span>
              {createdTimeLabel && (
                <span className="text-[11px] text-slate-400 font-mono">{createdTimeLabel}</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {derivedPmtId ? `Dibuat dari permintaan ${derivedPmtId}` : "Draf penawaran dibuat"} | Oleh{" "}
              {partnerName}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 flex-wrap">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-[#19376d]" />
            <h2 className="text-sm font-bold text-slate-900">Status pembuatan invoice</h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 whitespace-nowrap">
            {quotation.invoice_id ? "Invoice diterbitkan" : "Siap diterbitkan"}
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          {quotation.invoice_id ? (
            <>
              Invoice{" "}
              <strong className="font-mono text-[#19376d]">
                {quotation.invoice_number || "terkait"}
              </strong>{" "}
              untuk penawaran <strong>{quotation.quotation_number}</strong> sudah diterbitkan.
            </>
          ) : (
            <>
              Penawaran <strong>{quotation.quotation_number}</strong> senilai{" "}
              <strong className="text-[#19376d]">{formatRupiah(quotation.total_amount)}</strong> telah
              disetujui customer dan siap dikonversi menjadi invoice tagihan.
            </>
          )}
        </p>
        <div className="space-y-2">
          {quotation.invoice_id ? (
            <Link
              href={`/invoice/lihat/${encodeURIComponent(quotation.invoice_id)}`}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#19376d] hover:bg-[#122852] text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <ReceiptText className="w-4 h-4" />
              <span>
                {quotation.invoice_number
                  ? `Lihat invoice ${quotation.invoice_number}`
                  : "Lihat detail invoice"}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          ) : onCreateInvoice ? (
            <button
              type="button"
              onClick={onCreateInvoice}
              disabled={isConvertingInvoice}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#19376d] hover:bg-[#122852] disabled:opacity-60 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              suppressHydrationWarning
            >
              <ReceiptText className="w-4 h-4" />
              <span>{isConvertingInvoice ? "Membuat invoice..." : "Buat invoice sekarang"}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDownloadPdf}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#eef4ff] hover:bg-[#e2edff] text-xs font-bold text-[#19376d] transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <Download className="w-4 h-4" />
            <span>Unduh format PDF</span>
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#eef4ff] hover:bg-[#e2edff] text-xs font-bold text-[#19376d] transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <Printer className="w-4 h-4" />
            <span>Cetak dokumen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
