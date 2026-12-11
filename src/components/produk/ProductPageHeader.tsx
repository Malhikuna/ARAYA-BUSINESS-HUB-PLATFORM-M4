import React from "react";
import Link from "next/link";
import { BusinessMode } from "@/types/product";

export interface ProductPageHeaderProps {
  businessMode: BusinessMode;
  isAdmin?: boolean;
}

/**
 * Header judul dan tombol aksi tambah item katalog produk & jasa.
 */
export function ProductPageHeader({ businessMode, isAdmin = false }: ProductPageHeaderProps) {
  const pageTitle =
    businessMode === "Produk"
      ? "Katalog Produk"
      : businessMode === "Jasa"
      ? "Katalog Jasa"
      : "Katalog Produk & Jasa";

  const pageSubtitle =
    businessMode === "Produk"
      ? "Kelola produk fisik yang dapat dipakai pada pesanan dan invoice"
      : businessMode === "Jasa"
      ? "Kelola layanan jasa yang dapat dipakai pada penawaran"
      : "Kelola katalog produk fisik dan layanan jasa untuk penawaran dan tagihan";

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-2 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 tracking-tight">{pageTitle}</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">{pageSubtitle}</p>
      </div>

      <div className="flex items-center gap-2 self-start md:self-auto">
        <Link
          href={isAdmin || businessMode === "Semua" ? "/produk/tambah" : `/produk/tambah?mode=${businessMode}`}
          className="inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold shadow-xs transition-all w-full sm:w-auto shrink-0"
        >
          {isAdmin || businessMode === "Semua"
            ? "Tambah Item Katalog"
            : businessMode === "Produk"
            ? "Tambah Produk"
            : "Tambah Jasa"}
        </Link>
      </div>
    </div>
  );
}

