import React from "react";
import Link from "next/link";
import { LucideIcon, ArrowLeft, CheckCircle2, Clock, Lock } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";

export interface UnderConstructionViewProps {
  moduleName: string;
  icon: LucideIcon;
  description?: string;
  badgeLabel?: string;
  highlights?: string[];
}

export function UnderConstructionView({
  moduleName,
  icon: ModuleIcon,
  description,
  badgeLabel = "Segera Hadir",
  highlights,
}: UnderConstructionViewProps) {
  return (
    <div className="pb-12">
      <Breadcrumb items={[{ label: moduleName }]} className="mb-6" />

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs max-w-xl mx-auto my-6 sm:my-10 overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-linear-to-r from-[#19376d] via-[#2563eb] to-[#0e7490]"
        />

        <div className="p-6 sm:p-10 text-center">
          <div className="relative w-16 h-16 rounded-2xl bg-[#eef4ff] text-[#19376d] flex items-center justify-center mx-auto mb-5 border border-[#d6e4ff] shadow-2xs">
            <ModuleIcon className="w-8 h-8" aria-hidden="true" />
            <span
              aria-hidden="true"
              className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-white border border-slate-200 text-[#19376d] flex items-center justify-center shadow-2xs"
            >
              <Lock className="w-3 h-3" />
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eef4ff] border border-[#c7dafc] text-[#19376d] text-[11px] font-semibold mb-4">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{badgeLabel}</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-heading font-bold text-slate-900 tracking-tight mb-2.5">
            Halaman {moduleName} Segera Hadir
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
            {description ||
              `Antarmuka modul ${moduleName.toLowerCase()} sedang dalam tahap penyelarasan desain dan akan segera dibuka untuk digunakan.`}
          </p>

          {highlights && highlights.length > 0 && (
            <div className="mt-6 mb-7 bg-[#f8fafc] border border-slate-200/80 rounded-xl p-4 sm:p-5 text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                Fitur yang sedang disiapkan
              </p>
              <ul className="space-y-2.5">
                {highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed"
                  >
                    <CheckCircle2
                      className="w-4 h-4 text-[#0e7490] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div
            className={`flex flex-col sm:flex-row items-center justify-center gap-2.5 ${
              highlights && highlights.length > 0 ? "" : "mt-8"
            }`}
          >
            <Link
              href="/produk"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Kembali ke Katalog</span>
            </Link>
            <Link
              href="/pelanggan"
              className="w-full sm:w-auto inline-flex items-center justify-center px-5 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              Lihat Daftar Pelanggan
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
