"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Mail, MapPin, Pencil, Phone, Trash2 } from "lucide-react";
import { Customer } from "@/types/customer";
import { getCustomerPartnerInfo } from "@/lib/auth/dev-role";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export interface CustomerMobileCardListProps {
  customers: Customer[];
  showPartnerCol: boolean;
  showSourceCol: boolean;
  onRequestDelete: (customer: Customer) => void;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) agar data pelanggan
 * terbaca lengkap tanpa scroll horizontal kiri-kanan.
 */
export function CustomerMobileCardList({
  customers,
  showPartnerCol,
  showSourceCol,
  onRequestDelete,
}: CustomerMobileCardListProps) {
  const router = useRouter();

  if (customers.length === 0) {
    return (
      <div className="md:hidden px-5 py-12 text-center text-slate-400 text-xs">
        Tidak ada data pelanggan yang sesuai dengan pencarian.
      </div>
    );
  }

  return (
    <div className="md:hidden divide-y divide-slate-100">
      {customers.map((cust) => {
        const pInfo = getCustomerPartnerInfo(cust);
        const resolvedSource = cust.source || "Input partner";
        const isM5Source =
          resolvedSource === "Permintaan jasa" || resolvedSource === "Checkout katalog";
        const formattedPhone = normalizeInitialIndonesianPhone(cust.phone) || "-";
        const cleanEmail =
          cust.email?.trim() && cust.email.trim() !== "-" ? cust.email.trim().toLowerCase() : null;

        return (
          <div
            key={cust.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail pelanggan ${cust.name}`}
            onClick={() => router.push(`/pelanggan/lihat/${cust.id}`)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(`/pelanggan/lihat/${cust.id}`);
              }
            }}
            className={`p-4 space-y-3 outline-none transition-colors cursor-pointer ${
              cust.isNew ? "bg-emerald-50/40 hover:bg-emerald-50/70" : "hover:bg-[#f5f8ff] focus:bg-[#f5f8ff]"
            }`}
          >
            {/* Header Kartu: Avatar + Nama + Badge Baru / Sumber */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${cust.avatarBg}`}>
                    {cust.initials}
                  </div>
                  {cust.isNew && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-sm leading-snug wrap-break-word">
                      {cust.name}
                    </h3>
                    {cust.isNew && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-700 shrink-0">
                        Baru
                      </span>
                    )}
                  </div>
                  {showPartnerCol && (
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-600 flex-wrap">
                      <Building2 aria-hidden="true" className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate font-medium">{pInfo.partnerName}</span>
                      <span
                        className={`px-1.5 rounded text-[10px] font-semibold ${
                          pInfo.partnerType === "Produk"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {pInfo.partnerType}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {showSourceCol && (
                <span
                  className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                    isM5Source ? "bg-[#c5f0ff] text-[#0c4a6e]" : "bg-[#e0e7ff] text-[#1e1b4b]"
                  }`}
                >
                  {resolvedSource}
                </span>
              )}
            </div>

            {/* Rincian Kontak */}
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <Phone aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono text-slate-700 truncate">{formattedPhone}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <Mail aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {cleanEmail ? (
                  <span className="truncate">{cleanEmail}</span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
              <div className="flex items-start gap-2 min-w-0">
                <MapPin aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                {cust.address?.trim() ? (
                  <span className="line-clamp-2 leading-relaxed">{cust.address}</span>
                ) : (
                  <span className="text-slate-400 italic">Belum diisi</span>
                )}
              </div>
            </div>

            {/* Footer Aksi */}
            <div
              className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-[11px] text-slate-400">Ketuk kartu untuk detail</span>
              <div className="inline-flex items-center gap-2 shrink-0">
                <Link
                  href={`/pelanggan/ubah/${cust.id}`}
                  aria-label={`Ubah pelanggan ${cust.name}`}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#eef4ff] text-[#19376d] hover:bg-blue-100 text-xs font-semibold transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ubah</span>
                </Link>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDelete(cust);
                  }}
                  aria-label={`Hapus pelanggan ${cust.name}`}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-semibold transition-colors cursor-pointer"
                  suppressHydrationWarning
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
