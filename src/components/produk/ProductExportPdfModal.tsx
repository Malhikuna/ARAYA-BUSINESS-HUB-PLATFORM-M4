import React from "react";
import { ProductItem, BusinessMode } from "@/types/product";
import { ProductMetrics } from "@/components/produk/ProductMetricCards";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { partnerService } from "@/lib/services/partner-directory";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";

export interface ProductExportPdfModalProps {
  open: boolean;
  isAdmin?: boolean;
  selectedPartnerId?: string;
  onClose: () => void;
  onConfirmDownload: () => void;
  filteredProducts: ProductItem[];
  metrics: ProductMetrics;
  businessMode: BusinessMode;
  selectedCategory: string;
  selectedStatus: string;
  searchTerm: string;
  previewDateLabel: string;
}

/**
 * Modal pratinjau dokumen laporan PDF katalog produk dan jasa sebelum diunduh.
 */
export function ProductExportPdfModal({
  open,
  isAdmin = false,
  selectedPartnerId = "Semua partner",
  onClose,
  onConfirmDownload,
  filteredProducts,
  metrics,
  businessMode,
  selectedCategory,
  selectedStatus,
  searchTerm,
  previewDateLabel,
}: ProductExportPdfModalProps) {
  const isProductMode = businessMode === "Produk";
  const isServiceMode = businessMode === "Jasa";
  const itemUnitLabel = isProductMode ? "Produk" : isServiceMode ? "Jasa" : "Item katalog";
  const verifiedPartners = useVerifiedPartners();

  const partnerFilterLabel =
    selectedPartnerId === "Semua partner"
      ? "Semua"
      : verifiedPartners.find(
          (partner) => partner.partner_id.toLowerCase() === selectedPartnerId.toLowerCase()
        )?.nama_usaha ||
        partnerService.findVerifiedById(selectedPartnerId)?.nama_usaha ||
        selectedPartnerId;

  const hasActiveFilter =
    Boolean(searchTerm.trim()) ||
    (isAdmin && selectedPartnerId !== "Semua partner") ||
    (businessMode === "Semua" && selectedCategory !== "Semua kategori") ||
    selectedStatus !== "Semua status";
  const itemTypeLabel = isProductMode ? "produk" : isServiceMode ? "jasa" : "item katalog";

  const filters = [
    ...(isAdmin ? [{ label: "Partner", value: partnerFilterLabel }] : []),
    { label: "Kategori", value: businessMode === "Semua" ? selectedCategory : businessMode },
    { label: "Status", value: selectedStatus },
    { label: "Cari", value: searchTerm.trim() ? `"${searchTerm.trim()}"` : "Semua" },
  ];

  const categoryColumnHeader = isServiceMode
    ? "Satuan Layanan"
    : isProductMode
    ? "Stok"
    : "Kategori / Stok";

  const columns = [
    { header: "No", className: "w-9 text-slate-500" },
    { header: isServiceMode ? "Nama Layanan Jasa" : "Nama & SKU", className: "font-bold text-slate-900 wrap-break-word [overflow-wrap:anywhere]" },
    ...(isAdmin ? [{ header: "Partner", className: "text-slate-700 whitespace-nowrap" }] : []),
    { header: categoryColumnHeader, className: "text-slate-700 wrap-break-word [overflow-wrap:anywhere] min-w-[105px]" },
    { header: "Harga Acuan", align: "right" as const, className: "font-bold text-slate-900 whitespace-nowrap" },
    { header: "Status", className: "text-slate-700 whitespace-nowrap" },
    { header: "Deskripsi", className: "text-slate-700 wrap-break-word [overflow-wrap:anywhere]" },
  ];

  return (
    <ExportPdfPreviewModal
      open={open}
      title={
        isProductMode
          ? "Pratinjau laporan PDF katalog produk"
          : isServiceMode
          ? "Pratinjau laporan PDF katalog jasa"
          : "Pratinjau laporan PDF katalog"
      }
      documentSubtitle={
        isProductMode
          ? "Laporan Katalog Produk — Modul Penawaran & Tagihan Penjualan"
          : isServiceMode
          ? "Laporan Katalog Jasa — Modul Penawaran & Tagihan Penjualan"
          : "Laporan Katalog Produk & Jasa — Modul Penawaran & Tagihan Penjualan"
      }
      printedAtLabel={previewDateLabel}
      filters={filters}
      summaryCards={[
        {
          label: isProductMode ? "Total Produk Terdaftar" : isServiceMode ? "Total Jasa Terdaftar" : "Total Item Terdaftar",
          value: `${metrics.totalCount} ${itemUnitLabel}`,
          accent: "navy",
        },
        {
          label: isProductMode ? "Produk Aktif" : isServiceMode ? "Jasa Aktif" : "Item Katalog Aktif",
          value: `${metrics.totalCount - metrics.inactiveCount} ${isServiceMode ? "Siap ditawarkan" : "Siap ditransaksikan"}`,
          accent: "teal",
        },
        {
          label: "Data Terekspor (Sesuai Filter)",
          value: `${filteredProducts.length} ${itemUnitLabel}`,
          accent: "navy",
          highlightValue: true,
        },
      ]}
      columns={columns}
      rows={filteredProducts.map((item, idx) => {
        const partnerName =
          partnerService.findVerifiedById(item.partnerId)?.nama_usaha || item.partnerId || "-";
        const formattedStock = formatRibuan(String(item.stock ?? 0)) || "0";
        const thirdCell = isServiceMode
          ? `Per ${item.unit || "Paket"}`
          : isProductMode
          ? `${formattedStock} ${item.unit || "Unit"}`
          : item.category === "Produk"
          ? `Produk (${formattedStock} ${item.unit || "Unit"})`
          : `Jasa (Per ${item.unit || "Paket"})`;
        return [
          idx + 1,
          <div key={item.id}>
            <div className="font-bold text-slate-900 wrap-break-word [overflow-wrap:anywhere]">{item.name}</div>
            {item.category === "Produk" && !isServiceMode && (
              <div className="text-[10px] font-mono text-slate-500 font-normal">{item.sku}</div>
            )}
          </div>,
          ...(isAdmin ? [partnerName] : []),
          thirdCell,
          formatRupiah(item.price),
          item.status,
          item.description,
        ];
      })}
      emptyMessage={
        hasActiveFilter
          ? `Tidak ada data ${itemTypeLabel} yang sesuai dengan filter pencarian.`
          : `Belum ada data ${itemTypeLabel}.`
      }
      totalItems={filteredProducts.length}
      itemLabel="item katalog"
      onClose={onClose}
      onConfirmDownload={onConfirmDownload}
    />
  );
}

