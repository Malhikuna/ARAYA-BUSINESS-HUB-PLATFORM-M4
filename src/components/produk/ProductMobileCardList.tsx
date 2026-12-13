"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Pencil, Trash2 } from "lucide-react";
import { ProductItem } from "@/types/product";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { partnerService } from "@/lib/services/partner-directory";

export interface ProductMobileCardListProps {
  items: ProductItem[];
  isProductOnly: boolean;
  isServiceOnly: boolean;
  showPartnerCol: boolean;
  showSku: boolean;
  emptyMessage?: string;
  onRequestDelete: (item: ProductItem) => void;
}

/**
 * Tampilan daftar kartu vertikal khusus layar HP (< 768px) agar data katalog
 * terbaca penuh tanpa scroll horizontal kiri-kanan (mematuhi TB-06 & PRD 7.1).
 */
export function ProductMobileCardList({
  items,
  isProductOnly,
  isServiceOnly,
  showPartnerCol,
  showSku,
  emptyMessage = "Belum ada data item katalog.",
  onRequestDelete,
}: ProductMobileCardListProps) {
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
        const isActive = item.status === "Aktif";
        const isItemProduct = item.category === "Produk";
        const stockCount = item.stock ?? 0;
        const formattedStock = formatRibuan(String(stockCount)) || "0";
        const isLowStock = isItemProduct && stockCount <= 5;
        const partnerRecord = showPartnerCol
          ? partnerService.findVerifiedById(item.partnerId) ??
            partnerService.resolveDefaultPartnerForRole(
              isItemProduct ? "PARTNER_PRODUCT" : "PARTNER_SERVICE"
            )
          : null;
        const editHref = isProductOnly
          ? `/produk/ubah/${item.id}?mode=Produk`
          : isServiceOnly
          ? `/produk/ubah/${item.id}?mode=Jasa`
          : `/produk/ubah/${item.id}`;

        return (
          <div
            key={item.id}
            tabIndex={0}
            role="button"
            aria-label={`Lihat detail item ${item.name}`}
            onClick={() => router.push(`/produk/lihat/${item.id}`)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(`/produk/lihat/${item.id}`);
              }
            }}
            className="p-4 space-y-3 hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer"
          >
            {/* Header Kartu: Nama + SKU (khusus Produk) + Badge Status */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 text-sm leading-snug wrap-break-word">
                  {item.name}
                </h3>
                {showSku && isItemProduct && (
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5">{item.sku}</p>
                )}
              </div>
              {isActive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Aktif</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                  <span>Nonaktif</span>
                </span>
              )}
            </div>

            {/* Harga + Stok/Satuan + Partner (Admin) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading font-bold text-sm text-[#19376d] tabular-nums mr-1">
                {formatRupiah(item.price)}
              </span>

              {isItemProduct ? (
                <span
                  className={`inline-flex max-w-full items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums wrap-break-word [overflow-wrap:anywhere] ${
                    stockCount === 0
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : isLowStock
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-blue-50 text-blue-700"
                  }`}
                >
                  Stok: {formattedStock} {item.unit || "Unit"}
                </span>
              ) : (
                <span className="inline-flex max-w-full items-center px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700 wrap-break-word [overflow-wrap:anywhere]">
                  Per {item.unit || "Paket"}
                </span>
              )}

              {showPartnerCol && partnerRecord && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#f0f4fa] text-[11px] font-medium text-slate-700 max-w-full">
                  <Building2 aria-hidden="true" className="w-3 h-3 text-slate-500 shrink-0" />
                  <span className="truncate">{partnerRecord.nama_usaha}</span>
                  <span
                    className={`px-1.5 rounded text-[10px] font-semibold shrink-0 ${
                      partnerRecord.tipe_usaha === "PRODUCT"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-indigo-50 text-indigo-700"
                    }`}
                  >
                    {partnerRecord.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"}
                  </span>
                </span>
              )}
            </div>

            {/* Deskripsi Ringkas */}
            {item.description && (
              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                {item.description}
              </p>
            )}

            {/* Footer Aksi */}
            <div
              className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-[11px] text-slate-400">Ketuk kartu untuk detail</span>
              <div className="inline-flex items-center gap-2 shrink-0">
                <Link
                  href={editHref}
                  aria-label={`Ubah item ${item.name}`}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#eef4ff] text-[#19376d] hover:bg-blue-100 text-xs font-semibold transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ubah</span>
                </Link>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestDelete(item);
                  }}
                  aria-label={`Hapus item ${item.name}`}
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
