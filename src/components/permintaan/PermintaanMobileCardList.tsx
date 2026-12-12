"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Clock, Phone } from "lucide-react";
import { PermintaanItem } from "@/types/permintaan";
import { buildWhatsAppUrl } from "@/components/permintaan/whatsapp-url";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export interface PermintaanMobileCardListProps {
  items: PermintaanItem[];
  emptyMessage: string;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) untuk Daftar Permintaan Jasa
 * agar seluruh rincian terbaca penuh tanpa scroll horizontal kiri-kanan.
 */
export function PermintaanMobileCardList({
  items,
  emptyMessage,
}: PermintaanMobileCardListProps) {
  const router = useRouter();

  if (items.length === 0) {
    return (
      <div className="md:hidden px-5 py-12 text-center text-slate-500 text-xs">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-slate-100">
      {items.map((item) => {
        const isNew = item.status === "Baru";
        const waUrl = buildWhatsAppUrl(item.whatsapp);
        const displayCode = item.displayCode || item.id;
        const detailHref = `/permintaan/${encodeURIComponent(item.id)}`;
        const formattedPhone = normalizeInitialIndonesianPhone(item.whatsapp) || "-";

        return (
          <div
            key={item.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail permintaan ${displayCode}`}
            onClick={() => router.push(detailHref)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(detailHref);
              }
            }}
            className="p-4 space-y-3 hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer"
          >
            {/* Baris Atas: Nomor + Badge Status */}
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-xs text-slate-900 truncate">
                {displayCode}
              </span>
              {isNew ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#d5f0f6] text-[#0f5368] shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0e7490]" />
                  <span>Baru</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span>Sudah ditawarkan</span>
                </span>
              )}
            </div>

            {/* Judul Permintaan + Pill Jasa */}
            <div className="space-y-1.5">
              <h3 className="font-bold text-slate-900 text-sm leading-snug wrap-break-word">
                {item.title}
              </h3>
              <span
                className="inline-block max-w-full truncate px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#eef4ff] text-[#19376d]"
                title={item.serviceName}
              >
                {item.serviceName}
              </span>
            </div>

            {/* Info Customer & Kontak */}
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${
                    item.customerAvatarBg || "bg-blue-100 text-blue-700"
                  }`}
                >
                  {item.customerInitials || "C"}
                </div>
                <span className="font-semibold text-slate-800 truncate">{item.customerName}</span>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div
                  className="inline-flex items-center gap-1.5 min-w-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Phone aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-slate-700 hover:text-emerald-700 transition-colors truncate"
                      title="Hubungi customer via WhatsApp"
                    >
                      {formattedPhone}
                    </a>
                  ) : (
                    <span className="font-mono text-slate-500">{formattedPhone}</span>
                  )}
                </div>

                <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                  <Clock aria-hidden="true" className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>
                    {item.date} • {item.time}
                  </span>
                </div>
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
