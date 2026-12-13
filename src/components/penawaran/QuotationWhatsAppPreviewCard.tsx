"use client";

import React from "react";
import { Download, MessageCircle, ShieldCheck, CheckCheck } from "lucide-react";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { formatTanggalIndo, formatJamSingkat } from "@/lib/data/mock-quotations";

export interface QuotationWhatsAppPreviewCardProps {
  quotation: Quotation;
  isSending?: boolean;
  onDownloadPdf?: () => void;
  onSendToWhatsApp: () => void;
}

/**
 * Card Pratinjau pesan WhatsApp pada halaman detail penawaran Draf (selaras dengan POST /quotations/[id]/send).
 */
export function QuotationWhatsAppPreviewCard({
  quotation,
  isSending = false,
  onDownloadPdf,
  onSendToWhatsApp,
}: QuotationWhatsAppPreviewCardProps) {
  const pmtTitle = quotation.permintaan_title || quotation.items[0]?.name || "";
  const validUntilStr = quotation.valid_until ? formatTanggalIndo(quotation.valid_until) : "";
  const formattedTotal = formatRupiah(quotation.total_amount);
  const timeLabel = formatJamSingkat(
    quotation.updated_at || quotation.created_at || quotation.createdAt
  );

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
      <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
        <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
        <div>
          <h2 className="text-sm font-bold text-slate-900 leading-snug">Pratinjau pesan WhatsApp</h2>
          <p className="text-[11px] text-slate-400">Pesan yang akan dikirim ke customer</p>
        </div>
      </div>

      <div className="bg-[#e7fce3] border border-emerald-200/80 rounded-2xl p-4 text-xs text-slate-800 leading-relaxed shadow-2xs space-y-2 font-sans">
        <p>
          Halo <strong>{quotation.customer_name}</strong>,
        </p>
        <p>
          Berikut penawaran <strong>{quotation.quotation_number}</strong>
          {pmtTitle ? (
            <>
              {" "}untuk <strong>{pmtTitle}</strong>
            </>
          ) : null}{" "}
          dengan total <strong>{formattedTotal}</strong>
          {validUntilStr ? `, berlaku sampai ${validUntilStr}` : ""}.
        </p>
        <p>
          Silakan tinjau PDF penawaran terlampir dan balas pesan ini jika Anda menyetujui penawaran agar kami dapat menerbitkan invoice.
        </p>
        <p>Terima kasih.</p>
        <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400 pt-1">
          {timeLabel && <span>{timeLabel}</span>}
          <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
        </div>
      </div>

      <div className="flex items-start gap-2 text-[11px] text-slate-500">
        <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
        <span>Unduh PDF penawaran lalu lampirkan di WhatsApp; setelah customer menyetujui, klik &quot;Tandai disetujui&quot;.</span>
      </div>

      <div className="space-y-2">
        {onDownloadPdf && (
          <button
            type="button"
            onClick={onDownloadPdf}
            className="w-full h-10 rounded-xl bg-[#eef4ff] hover:bg-[#dbeafe] border border-blue-200/80 text-[#19376d] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <Download className="w-4 h-4" />
            <span>Unduh PDF</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSendToWhatsApp}
          disabled={isSending}
          className="w-full h-11 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
          suppressHydrationWarning
        >
          <MessageCircle className="w-4 h-4" />
          <span>{isSending ? "Mengirim..." : "Kirim ke WhatsApp"}</span>
        </button>
      </div>
    </div>
  );
}
