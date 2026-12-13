import { BusinessMode, ProductItem } from "@/types/product";
import { formatRibuan, formatRupiah } from "@/lib/format";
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
 * Selaras penuh dengan ProductExportPdfModal dan mematuhi TB-06 (mode Jasa menyembunyikan SKU & Stok).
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
        { title: "TOTAL PRODUK TERDAFTAR", value: `${totalCount} Produk`, accent: COLOR_NAVY },
        { title: "PRODUK AKTIF", value: `${activeCount} Siap ditransaksikan`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Produk`, accent: COLOR_NAVY, highlightValue: true },
      ]
    : isServiceMode
    ? [
        { title: "TOTAL JASA TERDAFTAR", value: `${totalCount} Jasa`, accent: COLOR_NAVY },
        { title: "JASA AKTIF", value: `${activeCount} Siap ditawarkan`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Jasa`, accent: COLOR_NAVY, highlightValue: true },
      ]
    : [
        { title: "TOTAL ITEM TERDAFTAR", value: `${totalCount} Item katalog`, accent: COLOR_NAVY },
        { title: "ITEM KATALOG AKTIF", value: `${activeCount} Siap ditransaksikan`, accent: COLOR_TEAL },
        { title: "DATA TEREKSPOR (SESUAI FILTER)", value: `${products.length} Item katalog`, accent: COLOR_NAVY, highlightValue: true },
      ];

  const partnerFilterLabel =
    selectedPartnerId === "Semua partner"
      ? "Semua"
      : partnerService.findVerifiedById(selectedPartnerId)?.nama_usaha || selectedPartnerId;

  const categoryColumnHeader = isServiceMode
    ? "Satuan Layanan"
    : isProductMode
    ? "Stok"
    : "Kategori / Stok";

  const columns = isAdmin
    ? [
        { header: "No", x: MARGIN_X + 3, maxChars: 3, font: "F1" as const, fontSize: 7.5, color: COLOR_SLATE_500 },
        {
          header: isServiceMode ? "Nama Layanan Jasa" : "Nama & SKU",
          x: MARGIN_X + 20,
          maxChars: 21,
          font: "F2" as const,
          fontSize: 7.8,
          color: COLOR_SLATE_900,
          sublineFont: "F3" as const,
          sublineFontSize: 6.8,
          sublineColor: COLOR_SLATE_500,
        },
        { header: "Partner", x: MARGIN_X + 132, maxChars: 17, font: "F1" as const, fontSize: 7.5, color: COLOR_SLATE_700 },
        {
          header: categoryColumnHeader,
          x: MARGIN_X + 216,
          maxChars: 21,
          font: "F1" as const,
          fontSize: 7.4,
          color: COLOR_SLATE_700,
        },
        { header: "Harga Acuan", x: MARGIN_X + 308, maxChars: 15, font: "F2" as const, fontSize: 7.6, color: COLOR_SLATE_900, align: "right" as const, width: 68 },
        { header: "Status", x: MARGIN_X + 392, maxChars: 9, font: "F1" as const, fontSize: 7.5, color: COLOR_SLATE_700 },
        { header: "Deskripsi", x: MARGIN_X + 438, maxChars: 20, font: "F1" as const, fontSize: 7.4, color: COLOR_SLATE_700 },
      ]
    : [
        { header: "No", x: MARGIN_X + 4, maxChars: 4, font: "F1" as const, fontSize: 8, color: COLOR_SLATE_500 },
        {
          header: isServiceMode ? "Nama Layanan Jasa" : "Nama & SKU",
          x: MARGIN_X + 28,
          maxChars: 25,
          font: "F2" as const,
          fontSize: 8.2,
          color: COLOR_SLATE_900,
          sublineFont: "F3" as const,
          sublineFontSize: 7,
          sublineColor: COLOR_SLATE_500,
        },
        {
          header: categoryColumnHeader,
          x: MARGIN_X + 162,
          maxChars: 16,
          font: "F1" as const,
          fontSize: 7.8,
          color: COLOR_SLATE_700,
        },
        { header: "Harga Acuan", x: MARGIN_X + 260, maxChars: 15, font: "F2" as const, fontSize: 8, color: COLOR_SLATE_900, align: "right" as const, width: 74 },
        { header: "Status", x: MARGIN_X + 348, maxChars: 10, font: "F1" as const, fontSize: 7.8, color: COLOR_SLATE_700 },
        { header: "Deskripsi", x: MARGIN_X + 398, maxChars: 26, font: "F1" as const, fontSize: 7.8, color: COLOR_SLATE_700 },
      ];

  const rows = products.map((item, idx) => {
    const showSkuInRow = !isServiceMode && item.category === "Produk";
    const nameCell = showSkuInRow ? `${item.name}\n${item.sku}` : item.name;
    const partnerCell =
      partnerService.findVerifiedById(item.partnerId)?.nama_usaha || item.partnerId || "-";
    const formattedStock = formatRibuan(String(item.stock ?? 0)) || "0";
    const thirdCell = isServiceMode
      ? `Per ${item.unit || "Paket"}`
      : isProductMode
      ? `${formattedStock} ${item.unit || "Unit"}`
      : item.category === "Produk"
      ? `Produk (${formattedStock} ${item.unit || "Unit"})`
      : `Jasa (Per ${item.unit || "Paket"})`;
    return isAdmin
      ? [String(idx + 1), nameCell, partnerCell, thirdCell, formatRupiah(item.price), item.status, item.description]
      : [String(idx + 1), nameCell, thirdCell, formatRupiah(item.price), item.status, item.description];
  });

  const filterPrefix = isAdmin ? `Partner: ${partnerFilterLabel} | ` : "";
  const categoryFilterLabel = effectiveMode === "Semua" ? selectedCategory : effectiveMode;
  const hasActiveFilter =
    Boolean(searchTerm.trim()) ||
    (isAdmin && selectedPartnerId !== "Semua partner") ||
    (effectiveMode === "Semua" && selectedCategory !== "Semua kategori") ||
    selectedStatus !== "Semua status";
  const itemTypeLabel = isProductMode ? "produk" : isServiceMode ? "jasa" : "item katalog";

  return buildTabularReportPdfBytes({
    subtitle,
    filterSummaryLine: `${filterPrefix}Kategori: ${categoryFilterLabel} | Status: ${selectedStatus} | Cari: ${filterSearchLabel}`,
    exportedAt,
    summaryCards,
    columns,
    rows,
    emptyMessage: hasActiveFilter
      ? `Tidak ada data ${itemTypeLabel} yang sesuai dengan filter pencarian.`
      : `Belum ada data ${itemTypeLabel}.`,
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
