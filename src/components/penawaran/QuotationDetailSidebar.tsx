"use client";

import React from "react";
import {
  FileText,
  Download,
  Printer,
  Check,
  MessageCircle,
  Info,
} from "lucide-react";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { useDevRole } from "@/lib/auth/dev-role";
import {
  derivePermintaanIdFromQuotationNumber,
  formatJamSingkat,
  formatTanggalIndo,
  formatWaktuPembaruan,
  normalizeQuotationStatus,
} from "@/lib/data/mock-quotations";
import { isUuid } from "@/lib/data/quotation-workflow-api";
import { QuotationWhatsAppPreviewCard } from "@/components/penawaran/QuotationWhatsAppPreviewCard";
import { QuotationApprovedSidebar } from "@/components/penawaran/QuotationApprovedSidebar";

export interface QuotationDetailSidebarProps {
  quotation: Quotation;
  isSendingWa?: boolean;
  isConvertingInvoice?: boolean;
  onSendToWhatsApp: () => void;
  onCreateInvoice?: () => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
}

/**
 * Sidebar kanan halaman detail penawaran Partner Jasa.
 * Menampilkan Pratinjau WhatsApp, Riwayat Aktivitas, & Tahapan Penawaran.
 */
export function QuotationDetailSidebar({
  quotation,
  isSendingWa = false,
  isConvertingInvoice = false,
  onSendToWhatsApp,
  onCreateInvoice,
  onDownloadPdf,
  onPrint,
}: QuotationDetailSidebarProps) {
  const { profile } = useDevRole();
  const canonicalStatus = normalizeQuotationStatus(quotation.status);
  const isDraft = canonicalStatus === "DRAFT";
  const isApproved = canonicalStatus === "APPROVED";

  const createdTimestamp = quotation.created_at || quotation.createdAt || quotation.updated_at;
  const createdTimeLabel = formatJamSingkat(createdTimestamp);
  const createdDateTimeLabel = createdTimestamp
    ? formatWaktuPembaruan(createdTimestamp)
    : formatTanggalIndo(quotation.quotation_date);
  const derivedPmtId =
    quotation.permintaan_id ||
    (!isUuid(quotation.id) ? derivePermintaanIdFromQuotationNumber(quotation.quotation_number) : undefined);

  // Mode Draf: tampilkan pratinjau pesan WhatsApp, tombol Unduh PDF, & tahapan awal
  if (isDraft) {
    return (
      <div className="space-y-6">
        <QuotationWhatsAppPreviewCard
          quotation={quotation}
          isSending={isSendingWa}
          onDownloadPdf={onDownloadPdf}
          onSendToWhatsApp={onSendToWhatsApp}
        />

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Tahapan penawaran</h2>
            <span className="text-xs text-slate-400 font-medium">1 aktivitas</span>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[#19376d] mt-1 shrink-0" />
              <div className="space-y-0.5 text-xs min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">Draf dibuat dari permintaan</span>
                  {createdTimeLabel && (
                    <span className="text-slate-400 text-[11px] font-mono">{createdTimeLabel}</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {derivedPmtId
                    ? `Dibuat dari permintaan ${derivedPmtId}`
                    : "Draf penawaran dibuat"}{" "}
                  | {createdDateTimeLabel} | Oleh {profile.name}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-[#f0f5fa] border border-[#d8e4f0] rounded-xl p-3 flex items-start gap-2 text-[11px] text-slate-600">
            <Info className="w-3.5 h-3.5 text-[#19376d] shrink-0 mt-0.5" />
            <span>Kirim penawaran ke WhatsApp customer untuk mendapatkan persetujuan sebelum menerbitkan invoice.</span>
          </div>
        </div>
      </div>
    );
  }

  const sentTimeLabel = formatJamSingkat(quotation.sent_at || quotation.updated_at || createdTimestamp);
  const approvedTimeLabel = formatJamSingkat(quotation.approved_at || quotation.updated_at || createdTimestamp);

  if (isApproved) {
    return (
      <QuotationApprovedSidebar
        quotation={quotation}
        partnerName={profile.name}
        derivedPmtId={derivedPmtId}
        createdTimeLabel={createdTimeLabel}
        sentTimeLabel={sentTimeLabel}
        approvedTimeLabel={approvedTimeLabel}
        isConvertingInvoice={isConvertingInvoice}
        onCreateInvoice={onCreateInvoice}
        onDownloadPdf={onDownloadPdf}
        onPrint={onPrint}
      />
    );
  }

  // Mode Terkirim: langkah Kirim ke WhatsApp sudah selesai, menunggu persetujuan customer
  const sentDateTimeLabel = quotation.sent_at ? formatWaktuPembaruan(quotation.sent_at) : null;
  const steps = [
    {
      num: 1,
      title: "Draf",
      badge: "Selesai",
      badgeClass: "bg-slate-100 text-slate-600",
      description: "Susun rincian jasa dan harga penawaran",
      status: "done",
    },
    {
      num: 2,
      title: "Kirim ke WhatsApp",
      hasWaIcon: true,
      description: sentDateTimeLabel
        ? `Terkirim ke WhatsApp customer pada ${sentDateTimeLabel}`
        : "Dokumen penawaran telah dikirim ke kontak WhatsApp customer",
      status: "done",
      badge: "Selesai",
      badgeClass: "bg-slate-100 text-slate-600",
    },
    {
      num: 3,
      title: "Disetujui customer",
      description: "Konfirmasi persetujuan customer lewat WhatsApp lalu klik Tandai disetujui",
      status: "active",
      badge: "Menunggu persetujuan",
      badgeClass: "bg-amber-50 text-amber-700",
    },
    {
      num: 4,
      title: "Invoice",
      description: "Terbitkan tagihan penjualan setelah disepakati",
      status: "upcoming",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Tahapan penawaran</h2>
          <span className="w-2 h-2 rounded-full bg-[#19376d]" />
        </div>

        <div className="relative space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {steps.map((s) => {
            const isDone = s.status === "done";
            const isActive = s.status === "active";

            return (
              <div key={s.num} className="relative flex items-start gap-3">
                <span
                  className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ring-4 ring-white shrink-0 mt-0.5 ${
                    isDone || isActive ? "bg-[#19376d] text-white" : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {isDone ? <Check className="w-3 h-3" strokeWidth={3} /> : s.num}
                </span>

                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-slate-900 truncate">{s.title}</span>
                      {s.hasWaIcon && <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </div>
                    {s.badge && (
                      <span className={`shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${s.badgeClass}`}>
                        {s.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{s.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#19376d] shrink-0" />
            <h2 className="text-sm font-bold text-slate-900">Rangkuman dokumen</h2>
          </div>
          <span className="font-mono text-xs font-bold text-[#19376d] whitespace-nowrap shrink-0">
            {quotation.quotation_number}
          </span>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-600">
            <span>Penerima</span>
            <span className="font-bold text-slate-900">{quotation.customer_name}</span>
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span>Jumlah jasa</span>
            <span className="font-semibold text-slate-800">{quotation.items.length} item layanan</span>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="font-bold text-slate-900 text-xs shrink-0">Total penawaran</span>
            <span
              className={`font-heading font-bold text-[#19376d] text-right whitespace-nowrap tabular-nums shrink-0 ${
                quotation.total_amount >= 1_000_000_000_000
                  ? "text-xs"
                  : quotation.total_amount >= 1_000_000_000
                  ? "text-xs sm:text-sm"
                  : quotation.total_amount >= 100_000_000
                  ? "text-sm"
                  : "text-sm sm:text-base"
              }`}
              title={formatRupiah(quotation.total_amount)}
            >
              {formatRupiah(quotation.total_amount)}
            </span>
          </div>
        </div>

        <div className="pt-2 space-y-2">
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
