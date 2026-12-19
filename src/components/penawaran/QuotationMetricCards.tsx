"use client";

import React from "react";
import { FileText, File, SendHorizontal, CheckCircle2 } from "lucide-react";

export interface QuotationMetricCardsProps {
  totalCount: number;
  drafCount: number;
  terkirimCount: number;
  disetujuiCount: number;
}

/**
 * 4 Kartu Metrik Ringkasan Modul Penawaran (Total Penawaran, Draf, Terkirim, Disetujui).
 */
export function QuotationMetricCards({
  totalCount,
  drafCount,
  terkirimCount,
  disetujuiCount,
}: QuotationMetricCardsProps) {
  return (
    <div className="grid grid-cols-1 @md:grid-cols-2 @4xl:grid-cols-4 gap-3 md:gap-4 lg:gap-5 mb-5 sm:mb-6">
      {/* 1. Total Penawaran */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Total penawaran</span>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-50 text-[#19376d] flex items-center justify-center shrink-0">
            <FileText aria-hidden="true" className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 leading-none tabular-nums">
            {totalCount}
          </span>
          <span className="text-xs text-slate-500">total</span>
        </div>
      </div>

      {/* 2. Draf */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Draf</span>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <File aria-hidden="true" className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 leading-none tabular-nums">
            {drafCount}
          </span>
          <span className="text-xs text-slate-500">draf</span>
        </div>
      </div>

      {/* 3. Terkirim */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Terkirim</span>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <SendHorizontal aria-hidden="true" className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 leading-none tabular-nums">
            {terkirimCount}
          </span>
          <span className="text-xs text-slate-500">menunggu persetujuan</span>
        </div>
      </div>

      {/* 4. Disetujui */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Disetujui</span>
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 aria-hidden="true" className="w-4 h-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 leading-none tabular-nums">
            {disetujuiCount}
          </span>
          <span className="text-xs text-slate-500">siap dibuatkan invoice</span>
        </div>
      </div>
    </div>
  );
}
