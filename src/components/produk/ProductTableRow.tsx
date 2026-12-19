import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { ProductItem } from "@/types/product";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { partnerService } from "@/lib/services/partner-directory";

export interface ProductTableRowProps {
  item: ProductItem;
  isProductOnly: boolean;
  isServiceOnly: boolean;
  showPartnerCol?: boolean;
  showSku?: boolean;
  onRequestDelete: (item: ProductItem) => void;
}

/**
 * Baris tabel item katalog produk atau jasa.
 */
export function ProductTableRow({
  item,
  isProductOnly,
  isServiceOnly,
  showPartnerCol = false,
  showSku = !isServiceOnly,
  onRequestDelete,
}: ProductTableRowProps) {
  const router = useRouter();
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

  return (
    <tr
      tabIndex={0}
      role="button"
      aria-label={`Lihat detail item ${item.name}`}
      title="Klik baris untuk melihat detail item katalog"
      onClick={() => router.push(`/produk/lihat/${item.id}`)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(`/produk/lihat/${item.id}`);
        }
      }}
      className="hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group"
    >
      <td className="px-3 py-3.5 truncate md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body bg-white group-hover:bg-[#f5f8ff] xl:bg-transparent transition-colors">
        <div className="font-bold text-slate-900 group-hover:text-[#19376d] transition-colors text-xs sm:text-sm truncate" title={item.name}>
          {item.name}
        </div>
        {showSku && isItemProduct && (
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">{item.sku}</div>
        )}
      </td>

      {showPartnerCol && partnerRecord && (
        <td className="px-2.5 py-3.5 truncate">
          <div className="font-semibold text-slate-800 text-xs truncate" title={partnerRecord.nama_usaha}>
            {partnerRecord.nama_usaha}
          </div>
          <span
            className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium ${
              partnerRecord.tipe_usaha === "PRODUCT"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-indigo-50 text-indigo-700"
            }`}
          >
            {partnerRecord.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"}
          </span>
        </td>
      )}

      {!isProductOnly && !isServiceOnly && (
        <td className="px-2.5 py-3.5 truncate text-slate-700">{item.category}</td>
      )}

      {!isServiceOnly && (
        <td className="px-2 py-3.5 whitespace-nowrap text-center overflow-hidden">
          {isItemProduct ? (
            <span
              className={`inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold overflow-hidden ${
                stockCount === 0
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : isLowStock
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : "bg-blue-50 text-blue-700"
              }`}
              title={isProductOnly ? formattedStock : `${formattedStock} ${item.unit || "Unit"}`}
            >
              <span className="tabular-nums truncate">
                {isProductOnly ? formattedStock : `${formattedStock} ${item.unit || "Unit"}`}
              </span>
            </span>
          ) : (
            <span
              className="inline-block max-w-full truncate align-middle px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-600"
              title={`Per ${item.unit || "Paket"}`}
            >
              Per {item.unit || "Paket"}
            </span>
          )}
        </td>
      )}

      {(isServiceOnly || isProductOnly) && (
        <td className="px-2.5 py-3.5 whitespace-nowrap text-slate-700 overflow-hidden">
          <span
            className="inline-block max-w-full truncate align-middle px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700"
            title={isServiceOnly ? `Per ${item.unit || "Paket"}` : item.unit || "Unit"}
          >
            {isServiceOnly ? `Per ${item.unit || "Paket"}` : item.unit || "Unit"}
          </span>
        </td>
      )}

      <td className="px-3 py-3.5 whitespace-nowrap text-right font-bold text-slate-900">
        {formatRupiah(item.price)}
      </td>
      <td className="pl-4 pr-3 py-3.5 text-slate-600 truncate" title={item.description || ""}>{item.description}</td>
      <td className="px-2.5 py-3.5 whitespace-nowrap">
        {isActive ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span>Aktif</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
            <span>Nonaktif</span>
          </span>
        )}
      </td>
      <td className="px-2.5 py-3.5 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center justify-end gap-1.5">
          <Link
            href={
              isProductOnly
                ? `/produk/ubah/${item.id}?mode=Produk`
                : isServiceOnly
                ? `/produk/ubah/${item.id}?mode=Jasa`
                : `/produk/ubah/${item.id}`
            }
            aria-label={`Ubah item ${item.name}`}
            title="Ubah item katalog"
            className="p-1.5 rounded-lg text-[#19376d] hover:bg-blue-50 transition-colors inline-flex items-center justify-center"
          >
            <Pencil className="w-3.5 h-3.5" />
          </Link>
          <span aria-hidden="true" className="text-slate-300 select-none text-xs">
            |
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDelete(item);
            }}
            aria-label={`Hapus item ${item.name}`}
            title="Hapus item katalog"
            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors inline-flex items-center justify-center cursor-pointer"
            suppressHydrationWarning
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

