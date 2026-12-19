"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Calendar, FileText, User } from "lucide-react";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import {
  derivePermintaanIdFromQuotationNumber,
  formatTanggalIndo,
  normalizeQuotationStatus,
} from "@/lib/data/mock-quotations";
import { formatRequestDisplayCode, isUuid } from "@/lib/data/quotation-workflow-api";

export interface QuotationMobileCardListProps {
  items: Quotation[];
  emptyMessage?: string;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) untuk Daftar Penawaran
 * agar nominal, status, dan tanggal mudah dibaca tanpa scroll samping.
 */
export function QuotationMobileCardList({
  items,
  emptyMessage = "Tidak ada data penawaran yang sesuai dengan pencarian atau filter.",
}: QuotationMobileCardListProps) {
  const router = useRouter();

  if (items.length === 0) {
    return (
      <div className="md:hidden px-5 py-12 text-center text-slate-400 text-xs">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-slate-100">
      {items.map((item) => {
        const canonicalStatus = normalizeQuotationStatus(item.status);
        const isApproved = canonicalStatus === "APPROVED";
        const isDraft = canonicalStatus === "DRAFT";

        const rawPmtId =
          item.permintaan_id ||
          item.service_request_id ||
          (!isUuid(item.id) ? derivePermintaanIdFromQuotationNumber(item.quotation_number) : undefined);
        const derivedPmtId = rawPmtId ? formatRequestDisplayCode(rawPmtId) : undefined;
        const pmtTitle = item.permintaan_title || item.notes || "Layanan konsultasi & jasa";

        return (
          <div
            key={item.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail penawaran ${item.quotation_number}`}
            onClick={() => router.push(`/penawaran/lihat/${item.id}`)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(`/penawaran/lihat/${item.id}`);
              }
            }}
            className="p-4 space-y-3 hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer"
          >
            {/* Header Kartu: Nomor + Badge Baru + Status */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="font-mono font-bold text-xs text-[#19376d]">
                  {item.quotation_number}
                </span>
                {item.isNew && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-[#19376d] shrink-0">
                    Baru
                  </span>
                )}
              </div>

              {isApproved ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Disetujui</span>
                </span>
              ) : isDraft ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Draf</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span>Terkirim</span>
                </span>
              )}
            </div>

            {/* Nominal & Customer */}
            <div className="space-y-1">
              <div className="font-heading font-bold text-sm text-slate-900 tabular-nums">
                {formatRupiah(item.total_amount)}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-700 font-semibold min-w-0">
                <User aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{item.customer_name}</span>
              </div>
            </div>

            {/* Permintaan Terhubung & Tanggal */}
            <div className="space-y-1.5 text-xs text-slate-600">
              {derivedPmtId && (
                <div className="flex items-start gap-1.5 min-w-0">
                  <FileText aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <p className="text-xs leading-snug line-clamp-2 min-w-0">
                    <span className="font-mono font-bold text-[#19376d]">{derivedPmtId}</span>
                    <span className="text-slate-400 mx-1.5">|</span>
                    <span>{pmtTitle}</span>
                  </p>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 flex-wrap">
                <Calendar aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{formatTanggalIndo(item.quotation_date)}</span>
                {item.valid_until && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span>Berlaku s/d {formatTanggalIndo(item.valid_until)}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
