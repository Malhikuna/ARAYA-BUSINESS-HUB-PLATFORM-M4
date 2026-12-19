import React from "react";
import type { ProductFormValues } from "@/components/produk/ProductFormView";
import { formatRibuan } from "@/lib/format";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";

export interface ProductSaveConfirmModalProps {
  open: boolean;
  isEdit: boolean;
  form: ProductFormValues;
  displaySku: string;
  previewPrice: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Modal konfirmasi penyimpanan penambahan atau pembaruan item katalog (adaptif Produk vs Jasa).
 */
export function ProductSaveConfirmModal({
  open,
  isEdit,
  form,
  displaySku,
  previewPrice,
  onConfirm,
  onCancel,
}: ProductSaveConfirmModalProps) {
  const isProduct = form.category === "Produk";
  const isService = form.category === "Jasa";
  const isActive = form.status === "Aktif";

  const title = isEdit
    ? isProduct
      ? "Simpan perubahan produk?"
      : isService
      ? "Simpan perubahan jasa?"
      : "Simpan perubahan item katalog?"
    : isProduct
    ? "Simpan produk baru?"
    : isService
    ? "Simpan jasa baru?"
    : "Simpan item katalog baru?";

  const description = isProduct
    ? isActive
      ? "Produk yang disimpan berstatus Aktif dan siap tersedia pada katalog penjualan untuk checkout pelanggan."
      : "Produk ini akan disimpan dalam status Nonaktif dan disembunyikan sementara dari transaksi baru."
    : isService
    ? isActive
      ? "Jasa yang disimpan berstatus Aktif dan dapat langsung dipilih saat menyusun penawaran."
      : "Jasa ini akan disimpan dalam status Nonaktif dan disembunyikan sementara dari pilihan penawaran."
    : isActive
    ? "Item yang disimpan berstatus Aktif dan tersedia pada katalog transaksi."
    : "Item ini akan disimpan dalam status Nonaktif dan disembunyikan sementara dari transaksi baru.";

  return (
    <ConfirmationModal
      open={open}
      title={title}
      subtitle={isProduct ? "Konfirmasi penyimpanan produk" : isService ? "Konfirmasi penyimpanan jasa" : "Konfirmasi penyimpanan katalog"}
      description={description}
      confirmLabel="Ya, simpan"
      variant="primary"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-900 wrap-break-word [overflow-wrap:anywhere]">{form.name.trim()}</div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 wrap-break-word [overflow-wrap:anywhere]">
            {isProduct ? `${displaySku} | ` : ""}{form.category || "Item"} | {form.status}
            {isProduct
              ? ` | Stok: ${formatRibuan(form.stock || "0") || "0"} ${form.unit || "Unit"}`
              : ` | Satuan: ${form.unit || "Paket"}`}
          </div>
        </div>
        <div className="text-xs font-heading font-bold text-[#19376d] shrink-0">{previewPrice}</div>
      </div>
    </ConfirmationModal>
  );
}
