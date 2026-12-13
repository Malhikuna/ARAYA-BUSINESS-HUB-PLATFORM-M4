"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import {
  formatTanggalIndo,
  derivePermintaanIdFromQuotationNumber,
  normalizeQuotationStatus,
} from "@/lib/data/mock-quotations";
import { formatRequestDisplayCode, isUuid } from "@/lib/data/quotation-workflow-api";
import { Pagination } from "@/components/common/Pagination";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { QuotationMobileCardList } from "@/components/penawaran/QuotationMobileCardList";

export interface QuotationTableProps {
  currentData: Quotation[];
  filteredCount: number;
  safeCurrentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  emptyMessage?: string;
  onPageChange: (page: number) => void;
}

/**
 * Tabel daftar penawaran harga Partner Jasa (PRD v4.2: status Draf/Terkirim/Disetujui, tanpa kolom Aksi).
 */
export function QuotationTable({
  currentData,
  filteredCount,
  safeCurrentPage,
  totalPages,
  startIndex,
  endIndex,
  emptyMessage = "Tidak ada data penawaran yang sesuai dengan pencarian atau filter.",
  onPageChange,
}: QuotationTableProps) {
  const router = useRouter();

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
      <QuotationMobileCardList items={currentData} emptyMessage={emptyMessage} />

      <ResponsiveTableScroll className="hidden md:block">
        <table className="w-full min-w-205 xl:min-w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70 whitespace-nowrap">
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]">Nomor</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Permintaan</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Customer</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Tanggal</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Berlaku sampai</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap text-right">Total</th>
              <th scope="col" className="px-3 py-3.5 whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {currentData.length > 0 ? (
              currentData.map((item) => {
                const canonicalStatus = normalizeQuotationStatus(item.status);
                const isApproved = canonicalStatus === "APPROVED";
                const isDraft = canonicalStatus === "DRAFT";

                // Resolusi nomor permintaan: hanya pakai relasi aktual untuk data DB UUID (hindari PMT palsu)
                const rawPmtId =
                  item.permintaan_id ||
                  item.service_request_id ||
                  (!isUuid(item.id) ? derivePermintaanIdFromQuotationNumber(item.quotation_number) : undefined);
                const derivedPmtId = rawPmtId ? formatRequestDisplayCode(rawPmtId) : undefined;
                const pmtTitle =
                  item.permintaan_title || item.notes || "Layanan konsultasi & jasa";

                return (
                  <tr
                    key={item.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Lihat detail penawaran ${item.quotation_number}`}
                    title="Klik baris untuk melihat detail penawaran"
                    onClick={() => router.push(`/penawaran/lihat/${item.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(`/penawaran/lihat/${item.id}`);
                      }
                    }}
                    className="hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group"
                  >
                    {/* 1. Nomor Penawaran */}
                    <td className="px-3 py-3.5 whitespace-nowrap font-mono md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body bg-white group-hover:bg-[#f5f8ff] transition-colors">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#19376d] group-hover:underline">
                          {item.quotation_number}
                        </span>
                        {item.isNew && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-[#19376d]">
                            Baru
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 2. Permintaan Terhubung */}
                    <td className="px-3 py-3.5 text-slate-700 max-w-52">
                      {derivedPmtId ? (
                        <div className="flex items-center gap-1.5 min-w-0" title={`${derivedPmtId} | ${pmtTitle}`}>
                          <span className="font-bold text-[#19376d] font-mono shrink-0">{derivedPmtId}</span>
                          <span className="text-slate-400 select-none shrink-0">|</span>
                          <span className="text-slate-600 font-normal truncate">{pmtTitle}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    {/* 3. Customer */}
                    <td className="px-3 py-3.5 font-medium text-slate-800 max-w-44 truncate" title={item.customer_name}>
                      {item.customer_name}
                    </td>

                    {/* 4. Tanggal Penawaran */}
                    <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">
                      {formatTanggalIndo(item.quotation_date)}
                    </td>

                    {/* 5. Berlaku Sampai */}
                    <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">
                      {item.valid_until ? formatTanggalIndo(item.valid_until) : "-"}
                    </td>

                    {/* 6. Total Nilai */}
                    <td className="px-3 py-3.5 font-bold text-slate-900 whitespace-nowrap tabular-nums text-right">
                      {formatRupiah(item.total_amount)}
                    </td>

                    {/* 7. Status (Draf=Abu-abu, Terkirim=Kuning, Disetujui=Hijau — PRD v4.2) */}
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Disetujui</span>
                        </span>
                      ) : isDraft ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                          <span>Draf</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          <span>Terkirim</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="px-4 sm:px-6 py-12 text-center text-slate-400 text-xs">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ResponsiveTableScroll>

      <Pagination
        currentPage={safeCurrentPage}
        totalPages={totalPages}
        totalItems={filteredCount}
        startIndex={startIndex}
        endIndex={endIndex}
        itemLabel="penawaran"
        onPageChange={onPageChange}
      />
    </div>
  );
}
