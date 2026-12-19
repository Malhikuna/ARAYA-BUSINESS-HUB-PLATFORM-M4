"use client";

import React from "react";
import { CheckCircle2, Inbox, RefreshCw } from "lucide-react";
import { OrderFilterStatus } from "@/types/invoice-order";

export interface OrderMetricCardsProps {
  baruCount: number;
  diprosesCount: number;
  selesaiCount: number;
  activeFilter: OrderFilterStatus;
  onSelectFilter: (filter: OrderFilterStatus) => void;
}

/**
 * 3 Kartu Metrik Ringkasan Modul Order (Baru, Diproses, Selesai) mengikuti
 * Lima Warna Status Baku (Kuning, Biru Muda, Hijau). Klik kartu untuk filter cepat.
 */
export function OrderMetricCards({
  baruCount,
  diprosesCount,
  selesaiCount,
  activeFilter,
  onSelectFilter,
}: OrderMetricCardsProps) {
  const toggleFilter = (target: Exclude<OrderFilterStatus, "ALL">) => {
    onSelectFilter(activeFilter === target ? "ALL" : target);
  };

  return (
    <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3 md:gap-4 lg:gap-5">
      {/* 1. Order Baru (Kuning) */}
      <button
        type="button"
        onClick={() => toggleFilter("baru")}
        aria-pressed={activeFilter === "baru"}
        className={`bg-white rounded-2xl p-4 sm:p-5 border text-left shadow-xs flex items-center justify-between gap-3 transition-all cursor-pointer ${
          activeFilter === "baru"
            ? "border-[#19376d]/40 ring-1 ring-[#19376d]/20"
            : "border-slate-100 hover:border-slate-200"
        }`}
        suppressHydrationWarning
      >
        <div className="space-y-1 min-w-0">
          <span className="text-xs font-medium text-slate-500">Order baru</span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
              {baruCount}
            </span>
            <span className="text-xs text-slate-400">perlu ditindaklanjuti</span>
          </div>
        </div>
        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
          <Inbox className="w-5 h-5" aria-hidden="true" />
        </div>
      </button>

      {/* 2. Diproses (Biru Muda) */}
      <button
        type="button"
        onClick={() => toggleFilter("diproses")}
        aria-pressed={activeFilter === "diproses"}
        className={`bg-white rounded-2xl p-4 sm:p-5 border text-left shadow-xs flex items-center justify-between gap-3 transition-all cursor-pointer ${
          activeFilter === "diproses"
            ? "border-[#19376d]/40 ring-1 ring-[#19376d]/20"
            : "border-slate-100 hover:border-slate-200"
        }`}
        suppressHydrationWarning
      >
        <div className="space-y-1 min-w-0">
          <span className="text-xs font-medium text-slate-500">Diproses</span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
              {diprosesCount}
            </span>
            <span className="text-xs text-slate-400">sedang dikerjakan</span>
          </div>
        </div>
        <div className="w-10 h-10 rounded-xl bg-[#d5f0f6] text-[#0f5368] flex items-center justify-center shrink-0">
          <RefreshCw className="w-5 h-5" aria-hidden="true" />
        </div>
      </button>

      {/* 3. Selesai (Hijau) */}
      <button
        type="button"
        onClick={() => toggleFilter("selesai")}
        aria-pressed={activeFilter === "selesai"}
        className={`bg-white rounded-2xl p-4 sm:p-5 border text-left shadow-xs flex items-center justify-between gap-3 transition-all cursor-pointer @md:col-span-2 @2xl:col-span-1 ${
          activeFilter === "selesai"
            ? "border-[#19376d]/40 ring-1 ring-[#19376d]/20"
            : "border-slate-100 hover:border-slate-200"
        }`}
        suppressHydrationWarning
      >
        <div className="space-y-1 min-w-0">
          <span className="text-xs font-medium text-slate-500">Selesai</span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
              {selesaiCount}
            </span>
            <span className="text-xs text-slate-400">telah rampung</span>
          </div>
        </div>
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
        </div>
      </button>
    </div>
  );
}
