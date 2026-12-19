"use client";

import React from "react";
import {
  Phone,
  Mail,
  MapPin,
  Building2,
  Eye,
  AlertCircle,
} from "lucide-react";

export interface CustomerProfileSidebarProps {
  title?: string;
  statusVariant: "draft" | "active" | "error";
  errorBadgeLabel?: string;
  initials: string;
  displayName: string;
  phoneText: string;
  emailText: string;
  addressText: string;
  isItalicPlaceholder?: boolean;
  customerId?: string;
}

export function CustomerProfileSidebar({
  title = "Pratinjau profil pelanggan",
  statusVariant,
  errorBadgeLabel = "Data belum lengkap",
  initials,
  displayName,
  phoneText,
  emailText,
  addressText,
  isItalicPlaceholder = true,
}: CustomerProfileSidebarProps) {
  const hasPhone = Boolean(phoneText && phoneText !== "Belum diisi" && phoneText !== "—");
  const hasEmail = Boolean(emailText && emailText !== "Belum diisi" && emailText !== "—");
  const hasAddress = Boolean(addressText && addressText !== "Belum ada rincian alamat" && addressText !== "—");
  const completenessLabel =
    hasPhone && hasEmail && hasAddress
      ? "Lengkap"
      : hasPhone
      ? "Data wajib terisi"
      : "Belum lengkap";
  const infoTextClass = isItalicPlaceholder
    ? "min-w-0 flex-1 truncate pr-1.5 italic text-slate-500"
    : "min-w-0 flex-1 truncate pr-1.5 text-slate-600";
  const emailTextClass = isItalicPlaceholder
    ? "min-w-0 flex-1 break-all line-clamp-2 pr-1.5 italic text-slate-500 leading-snug"
    : "min-w-0 flex-1 break-all line-clamp-2 pr-1.5 text-slate-600 leading-snug";
  const addressTextClass = isItalicPlaceholder
    ? "min-w-0 flex-1 wrap-break-word [overflow-wrap:anywhere] line-clamp-3 pr-1.5 italic text-slate-500 leading-relaxed"
    : "min-w-0 flex-1 wrap-break-word [overflow-wrap:anywhere] line-clamp-3 pr-1.5 text-slate-600 leading-relaxed";

  return (
    <div className="lg:col-span-4 min-w-0 space-y-5">
      {/* Card Pratinjau Profil Pelanggan */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-100 space-y-4 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-xs">
            <Eye className="w-4 h-4 text-[#19376d]" />
            <span>{title}</span>
          </div>

          {statusVariant === "error" ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
              <AlertCircle className="w-3 h-3 text-red-600 shrink-0" />
              <span>{errorBadgeLabel}</span>
            </span>
          ) : statusVariant === "active" ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              Aktif
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#eef4ff] text-[#19376d]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#19376d]" />
              Draf
            </span>
          )}
        </div>

        <div className="bg-[#f0f4fa] rounded-2xl p-4 space-y-3 min-w-0 overflow-hidden">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#102a54] text-white flex items-center justify-center font-bold text-base shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="font-bold text-slate-900 text-sm wrap-break-word [overflow-wrap:anywhere] line-clamp-2"
                title={displayName}
              >
                {displayName}
              </div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                <Building2 className="w-3 h-3 shrink-0" />
                <span>Pelanggan korporat / perorangan</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 pt-1 text-xs text-slate-600">
            <div className="flex items-center gap-2 min-w-0">
              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className={`${infoTextClass} ${!isItalicPlaceholder ? "font-mono" : ""}`}>
                {phoneText}
              </span>
            </div>
            <div className="flex items-start gap-2 min-w-0">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span className={emailTextClass} title={hasEmail ? emailText : undefined}>
                {emailText}
              </span>
            </div>
            <div className="flex items-start gap-2 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span className={addressTextClass} title={hasAddress ? addressText : undefined}>
                {addressText}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="bg-[#f8fafc] border border-slate-100 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-medium mb-1">Kontak WhatsApp</div>
            <div className={`text-sm font-bold ${hasPhone ? "text-emerald-700" : "text-slate-500"}`}>
              {hasPhone ? "Siap dihubungi" : "Belum diisi"}
            </div>
          </div>
          <div className="bg-[#f8fafc] border border-slate-100 rounded-xl p-3">
            <div className="text-[11px] text-slate-400 font-medium mb-1">Kelengkapan data</div>
            <div className={`text-sm font-bold ${hasPhone ? "text-[#19376d]" : "text-slate-500"}`}>
              {completenessLabel}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

