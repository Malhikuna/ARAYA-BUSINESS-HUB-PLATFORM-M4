"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Download, ExternalLink, MessageCircle, Pencil, ReceiptText } from "lucide-react";
import { CanonicalQuotationStatus } from "@/lib/quotation-helpers";

export interface QuotationDetailHeaderProps {
  quotationNumber: string;
  canonicalStatus: CanonicalQuotationStatus;
  invoiceId?: string;
  invoiceNumber?: string;
  isSendingWa: boolean;
  isApproving?: boolean;
  isConvertingInvoice?: boolean;
  onEdit: () => void;
  onDownloadPdf?: () => void;
  onMarkApproved?: () => void;
  onCreateInvoice: () => void;
  onSendWhatsApp: () => void;
}

/**
 * Header halaman detail penawaran Partner Jasa (PRD v4.2):
 * - Draf: Ubah + Unduh PDF + Buat invoice (terkunci -> alert UC-06) + Kirim ke WhatsApp
 * - Terkirim: Keterangan "Menunggu persetujuan customer" + Revisi (-> Draf) + Unduh PDF + Kirim ulang WA + Tandai disetujui + Buat invoice (alert UC-06)
 * - Disetujui: Unduh PDF + Buat invoice (atau Lihat invoice jika sudah terbit)
 */
export function QuotationDetailHeader({
  quotationNumber,
  canonicalStatus,
  invoiceId,
  invoiceNumber,
  isSendingWa,
  isApproving = false,
  isConvertingInvoice = false,
  onEdit,
  onDownloadPdf,
  onMarkApproved,
  onCreateInvoice,
  onSendWhatsApp,
}: QuotationDetailHeaderProps) {
  const isDraft = canonicalStatus === "DRAFT";
  const isSent = canonicalStatus === "SENT";
  const isApproved = canonicalStatus === "APPROVED";

  return (
    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl sm:text-2xl xl:text-[26px] font-heading font-bold text-slate-900 tracking-tight">
            Penawaran <span className="whitespace-nowrap">{quotationNumber}</span>
          </h1>
          {isDraft ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
              <span>Draf</span>
            </span>
          ) : isSent ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Terkirim</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Disetujui</span>
            </span>
          )}
        </div>
        {isSent && (
          <p className="text-xs text-amber-800 font-medium">
            Menunggu persetujuan customer lewat WhatsApp
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
        {!isApproved && (
          <button
            type="button"
            onClick={onEdit}
            title={isSent ? "Revisi penawaran (otomatis kembali ke Draf)" : "Ubah dokumen penawaran"}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 shadow-xs transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <Pencil className="w-4 h-4 text-slate-500" />
            <span>{isSent ? "Revisi" : "Ubah"}</span>
          </button>
        )}

        {onDownloadPdf && (
          <button
            type="button"
            onClick={onDownloadPdf}
            title="Pratinjau & unduh dokumen PDF penawaran"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200/80 text-xs font-semibold text-[#19376d] bg-[#eef4ff] hover:bg-[#dbeafe] shadow-xs transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <Download className="w-4 h-4 text-[#19376d]" />
            <span>Unduh PDF</span>
          </button>
        )}

        {isSent && (
          <button
            type="button"
            onClick={onSendWhatsApp}
            disabled={isSendingWa}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            suppressHydrationWarning
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>{isSendingWa ? "Mengirim..." : "Kirim ulang WA"}</span>
          </button>
        )}

        {isSent && onMarkApproved && (
          <button
            type="button"
            onClick={onMarkApproved}
            disabled={isApproving}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0e7490] hover:bg-[#0c5f76] disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isApproving ? "Menyimpan..." : "Tandai disetujui"}</span>
          </button>
        )}

        {isApproved && invoiceId ? (
          <Link
            href={`/invoice/lihat/${encodeURIComponent(invoiceId)}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#19376d] text-xs font-bold text-white bg-[#19376d] hover:bg-[#122852] shadow-xs transition-colors cursor-pointer"
          >
            <ReceiptText className="w-4 h-4 text-white" />
            <span>{invoiceNumber ? `Lihat invoice ${invoiceNumber}` : "Lihat invoice"}</span>
            <ExternalLink className="w-3.5 h-3.5 text-white" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={onCreateInvoice}
            disabled={isApproved && isConvertingInvoice}
            aria-disabled={!isApproved}
            title={
              isApproved
                ? "Buat tagihan invoice"
                : "Invoice belum dapat dibuat. Penawaran belum disetujui customer."
            }
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold shadow-xs transition-colors ${
              isApproved
                ? "border-[#19376d] text-white bg-[#19376d] hover:bg-[#122852] cursor-pointer disabled:opacity-60"
                : "border-slate-200 text-slate-400 bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold"
            }`}
            suppressHydrationWarning
          >
            <ReceiptText className={`w-4 h-4 ${isApproved ? "text-white" : "text-slate-400"}`} />
            <span>{isConvertingInvoice ? "Membuat invoice..." : "Buat invoice"}</span>
          </button>
        )}

        {isDraft && (
          <button
            type="button"
            onClick={onSendWhatsApp}
            disabled={isSendingWa}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-60 shadow-xs transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <MessageCircle className="w-4 h-4" />
            <span>{isSendingWa ? "Mengirim..." : "Kirim ke WhatsApp"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
