import { BusinessMode, ProductItem } from "@/types/product";
import { formatRupiah } from "@/lib/format";
import { partnerService } from "@/lib/services/partner-directory";
import {
  MARGIN_X,
  COLOR_NAVY,
  COLOR_TEAL,
  COLOR_SLATE_900,
  COLOR_SLATE_700,
  COLOR_SLATE_500,
  buildTabularReportPdfBytes,
  triggerPdfDownload,
  wrapColumnText,
} from "@/lib/pdf-tabular-builder";

export { wrapColumnText };

export interface ProductPdfExportOptions {
  products: ProductItem[];
  totalCount: number;
  activeCount: number;
  selectedCategory: string;
  selectedStatus: string;
  searchTerm: string;
  businessMode?: BusinessMode;
  isAdmin?: boolean;
  selectedPartnerId?: string;
  exportedAt?: Date;
}

/**
 * Menghasilkan dokumen PDF 1.4 standar (A4 Portrait) berisi laporan katalog produk atau jasa.
 * Mematuhi TB-06: mode Jasa menyembunyikan SKU dan Stok sepenuhnya.
 */
export function buildProductReportPdfBytes(
  options: ProductPdfExportOptions
): Uint8Array {
  const {
    products,
    totalCount,
    activeCount,
    selectedCategory,
    selectedStatus,
    searchTerm,
    businessMode,
    isAdmin = false,
    selectedPartnerId = "Semua partner",
    exportedAt = new Date(),
  } = options;

  const effectiveMode: BusinessMode =
    businessMode ??
    (selectedCategory === "Jasa"
      ? "Jasa"
      : selectedCategory === "Produk"
      ? "Produk"
      : "Semua");
  const isProductMode = effectiveMode === "Produk";
  const isServiceMode = effectiveMode === "Jasa";

  const filterSearchLabel = searchTerm.trim() ? `"${searchTerm.trim()}"` : "Semua";
  const subtitle = isProductMode
    ? "Laporan Katalog Produk - Modul Penawaran & Tagihan Penjualan"
    : isServiceMode
    ? "Laporan Katalog Jasa - Modul Penawaran & Tagihan Penjualan"
    : "Laporan Katalog Produk & Jasa - Modul Penawaran & Tagihan Penjualan";

  const summaryCards = isProductMode
    ? [
        { title: "TOTAL PRODUK", value: `${totalCount} Produk terdaftar`, accent: COLOR_NAVY },
        { title: "PRODUK AKTIF", value: `${activeCount} Siap dijual`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Produk`, accent: COLOR_NAVY },
      ]
    : isServiceMode
    ? [
        { title: "TOTAL JASA", value: `${totalCount} Jasa terdaftar`, accent: COLOR_NAVY },
        { title: "JASA AKTIF", value: `${activeCount} Siap ditawarkan`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Jasa`, accent: COLOR_NAVY },
      ]
    : [
        { title: "TOTAL PRODUK & JASA", value: `${totalCount} Item terdaftar`, accent: COLOR_NAVY },
        { title: "ITEM KATALOG AKTIF", value: `${activeCount} Siap ditransaksikan`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Item katalog`, accent: COLOR_NAVY },
      ];

  const partnerFilterLabel =
    selectedPartnerId === "Semua partner"
      ? "Semua"
      : partnerService.findVerifiedById(selectedPartnerId)?.nama_usaha || selectedPartnerId;

  const columns = isAdmin
    ? [
        { header: "No", x: MARGIN_X, maxChars: 3, font: "F1" as const, fontSize: 8, color: COLOR_SLATE_500 },
        {
          header: isServiceMode ? "Nama Jasa" : "Nama & SKU",
          x: MARGIN_X + 22,
          maxChars: 20,
          font: "F2" as const,
          fontSize: 8,
          color: COLOR_SLATE_900,
        },
        { header: "Partner", x: MARGIN_X + 138, maxChars: 16, font: "F1" as const, fontSize: 7.8, color: COLOR_SLATE_700 },
        {
          header: isServiceMode ? "Satuan Layanan" : isProductMode ? "Stok" : "Kategori",
          x: MARGIN_X + 228,
          maxChars: 10,
          font: "F1" as const,
          fontSize: 7.8,
          color: COLOR_SLATE_700,
        },
        { header: "Harga Acuan", x: MARGIN_X + 286, maxChars: 14, font: "F2" as const, fontSize: 7.8, color: COLOR_SLATE_900, align: "right" as const, width: 68 },
        { header: "Status", x: MARGIN_X + 364, maxChars: 8, font: "F1" as const, fontSize: 7.8, color: COLOR_SLATE_700 },
        { header: "Deskripsi", x: MARGIN_X + 408, maxChars: 22, font: "F1" as const, fontSize: 7.8, color: COLOR_SLATE_700 },
      ]
    : [
        { header: "No", x: MARGIN_X, maxChars: 4, font: "F1" as const, fontSize: 8.5, color: COLOR_SLATE_500 },
        {
          header: isServiceMode ? "Nama Jasa" : "Nama & SKU",
          x: MARGIN_X + 26,
          maxChars: 24,
          font: "F2" as const,
          fontSize: 8.5,
          color: COLOR_SLATE_900,
        },
        {
          header: isServiceMode ? "Satuan Layanan" : isProductMode ? "Stok" : "Kategori",
          x: MARGIN_X + 166,
          maxChars: 11,
          font: "F1" as const,
          fontSize: 8,
          color: COLOR_SLATE_700,
        },
        { header: "Harga Acuan", x: MARGIN_X + 220, maxChars: 16, font: "F2" as const, fontSize: 8, color: COLOR_SLATE_900, align: "right" as const, width: 80 },
        { header: "Status", x: MARGIN_X + 312, maxChars: 10, font: "F1" as const, fontSize: 8, color: COLOR_SLATE_700 },
        { header: "Deskripsi", x: MARGIN_X + 366, maxChars: 28, font: "F1" as const, fontSize: 8, color: COLOR_SLATE_700 },
      ];

  const rows = products.map((item, idx) => {
    const showSkuInRow = !isServiceMode && item.category === "Produk";
    const nameCell = showSkuInRow ? `${item.name} (${item.sku})` : item.name;
    const partnerCell =
      partnerService.findVerifiedById(item.partnerId)?.nama_usaha || item.partnerId || "-";
    const thirdCell = isServiceMode
      ? `Per ${item.unit || "Paket"}`
      : isProductMode
      ? `${item.stock ?? 0} ${item.unit || "Unit"}`
      : item.category;
    return isAdmin
      ? [String(idx + 1), nameCell, partnerCell, thirdCell, formatRupiah(item.price), item.status, item.description]
      : [String(idx + 1), nameCell, thirdCell, formatRupiah(item.price), item.status, item.description];
  });

  const filterPrefix = isAdmin ? `Partner: ${partnerFilterLabel} | ` : "";

  return buildTabularReportPdfBytes({
    subtitle,
    filterSummaryLine: `${filterPrefix}Kategori: ${selectedCategory} | Status: ${selectedStatus} | Cari: ${filterSearchLabel}`,
    exportedAt,
    summaryCards,
    columns,
    rows,
    emptyMessage: isProductMode
      ? "Tidak ada data produk yang sesuai dengan filter pencarian."
      : isServiceMode
      ? "Tidak ada data jasa yang sesuai dengan filter pencarian."
      : "Tidak ada data produk atau jasa yang sesuai dengan filter pencarian.",
  });
}

export function downloadProductReportPdf(
  options: ProductPdfExportOptions
): void {
  const pdfBytes = buildProductReportPdfBytes(options);
  const dateSlug = (options.exportedAt || new Date()).toISOString().slice(0, 10);
  const filePrefix =
    options.businessMode === "Produk"
      ? "katalog-produk-araya"
      : options.businessMode === "Jasa"
      ? "katalog-jasa-araya"
      : "katalog-produk-jasa-araya";
  triggerPdfDownload(pdfBytes, `${filePrefix}-${dateSlug}.pdf`);
}
