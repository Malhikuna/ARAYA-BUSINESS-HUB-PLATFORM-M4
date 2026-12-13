import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Breadcrumb, BreadcrumbItem } from "@/components/common/Breadcrumb";

export interface AccessRestrictedCardProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  roleLabel?: string;
  badgeLabel?: string;
  breadcrumbItems?: BreadcrumbItem[];
}

/**
 * Tampilan terpusat saat akses halaman atau data dibatasi lintas peran maupun lintas partner.
 */
export function AccessRestrictedCard({
  title,
  description,
  backHref,
  backLabel,
  secondaryHref,
  secondaryLabel,
  roleLabel,
  badgeLabel = "Akses Dibatasi",
  breadcrumbItems,
}: AccessRestrictedCardProps) {
  return (
    <div className="space-y-4 pb-10">
      {breadcrumbItems && breadcrumbItems.length > 0 && (
        <Breadcrumb items={breadcrumbItems} separator="/" />
      )}

      <section
        role="alert"
        aria-labelledby="access-restricted-heading"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-xs max-w-lg mx-auto my-8 sm:my-12 p-6 sm:p-8 text-center"
      >
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="mt-4 inline-flex items-center px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-700 tracking-wide">
          {badgeLabel}
        </div>

        <h1
          id="access-restricted-heading"
          className="mt-3 text-lg sm:text-xl font-heading font-bold text-slate-900 tracking-tight"
        >
          {title}
        </h1>

        <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto">
          {description}
        </p>

        {roleLabel && (
          <div className="mt-5 rounded-xl bg-[#f8fafc] border border-slate-200/80 px-4 py-3 text-left text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-slate-800">Peran aktif: {roleLabel}.</span>{" "}
            {roleLabel.toLowerCase().includes("administrator")
              ? "Anda hanya memiliki izin untuk mengelola data Katalog dan Pelanggan lintas partner."
              : "Anda hanya dapat melihat dan mengelola data yang sesuai dengan jenis usaha serta akun partner Anda."}
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <Link
            href={backHref}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>

          {secondaryHref && secondaryLabel && (
            <Link
              href={secondaryHref}
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
