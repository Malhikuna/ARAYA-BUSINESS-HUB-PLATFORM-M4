import React from "react";
import { ProductItem } from "@/types/product";
import { formatRupiah } from "@/lib/format";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";

export interface ProductDeleteModalProps {
  product: ProductItem | null;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal konfirmasi penghapusan item dari katalog produk atau jasa (adaptif tipe usaha).
 */
export function ProductDeleteModal({
  product,
  isDeleting = false,
  onCancel,
  onConfirm,
}: ProductDeleteModalProps) {
  const isProduct = product?.category === "Produk";
  const isService = product?.category === "Jasa";

  return (
    <ConfirmationModal
      open={Boolean(product)}
      title={isProduct ? "Hapus produk?" : isService ? "Hapus layanan jasa?" : "Hapus item katalog?"}
      subtitle={
        isProduct
          ? "Konfirmasi penghapusan produk dari katalog"
          : isService
          ? "Konfirmasi penghapusan jasa dari katalog"
          : "Konfirmasi penghapusan item dari katalog"
      }
      description={
        isProduct
          ? "Apakah Anda yakin ingin menghapus produk ini? Produk yang telah dihapus tidak akan tampil lagi pada katalog penjualan dan pesanan baru."
          : isService
          ? "Apakah Anda yakin ingin menghapus jasa ini? Jasa yang telah dihapus tidak akan tampil lagi pada pilihan katalog penawaran baru."
          : "Apakah Anda yakin ingin menghapus item ini? Item yang telah dihapus tidak akan tampil lagi pada katalog transaksi baru."
      }
      confirmLabel={isDeleting ? "Menghapus..." : "Ya, hapus"}
      variant="danger"
      onConfirm={onConfirm}
      onCancel={() => !isDeleting && onCancel()}
    >
      {product && (
        <>
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 wrap-break-word [overflow-wrap:anywhere]">{product.name}</div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5 wrap-break-word [overflow-wrap:anywhere]">
                {product.category === "Produk" ? `${product.sku} | ` : ""}{product.category} | {product.status}
              </div>
            </div>
            <div className="text-xs font-heading font-bold text-[#19376d] shrink-0">
              {formatRupiah(product.price)}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-200/80 text-xs text-slate-600 leading-relaxed wrap-break-word [overflow-wrap:anywhere] line-clamp-3">
            {product.description}
          </div>
        </>
      )}
    </ConfirmationModal>
  );
}
