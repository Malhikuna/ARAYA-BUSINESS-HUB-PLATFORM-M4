import { Quotation, QuotationFilterStatus } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { formatTanggalIndo, getQuotationStatusLabel } from "@/lib/quotation-helpers";
import { formatRequestDisplayCode } from "@/lib/quotation-workflow-helpers";
import {
  MARGIN_X,
  COLOR_NAVY,
  COLOR_TEAL,
  COLOR_SLATE_900,
  COLOR_SLATE_700,
  COLOR_SLATE_500,
  buildTabularReportPdfBytes,
  triggerPdfDownload,
} from "@/lib/pdf-tabular-builder";

export interface QuotationListPdfOptions {
  quotations: Quotation[];
  drafCount: number;
  terkirimCount: number;
  disetujuiCount: number;
  statusFilter: QuotationFilterStatus;
  searchQuery: string;
  exportedAt?: Date;
}

export function downloadQuotationListPdf(options: QuotationListPdfOptions): void {
  const {
    quotations,
    drafCount,
    terkirimCount,
    disetujuiCount,
    statusFilter,
    searchQuery,
    exportedAt = new Date(),
  } = options;

  const statusLabel =
    statusFilter === "APPROVED"
      ? "Disetujui"
      : statusFilter === "DRAFT"
      ? "Draf"
      : statusFilter === "SENT" || statusFilter === "PENDING_APPROVAL"
      ? "Terkirim"
      : "Semua status";

  const pdfBytes = buildTabularReportPdfBytes({
    subtitle: "Laporan Daftar Penawaran (Quotation) - Modul Penawaran & Tagihan Penjualan",
    filterSummaryLine: `Filter Status: ${statusLabel} | Cari: ${searchQuery.trim() ? `"${searchQuery.trim()}"` : "Semua"}`,
    exportedAt,
    summaryCards: [
      { title: "DRAF", value: `${drafCount} Draf`, accent: COLOR_NAVY },
      { title: "TERKIRIM", value: `${terkirimCount} Terkirim`, accent: COLOR_NAVY, highlightValue: true },
      { title: "DISETUJUI", value: `${disetujuiCount} Disetujui`, accent: COLOR_TEAL },
    ],
    columns: [
      { header: "Nomor", x: MARGIN_X + 3, maxChars: 16, font: "F3", fontSize: 7, color: COLOR_SLATE_900 },
      { header: "Permintaan", x: MARGIN_X + 74, maxChars: 19, font: "F1", fontSize: 7.2, color: COLOR_SLATE_700 },
      { header: "Customer", x: MARGIN_X + 162, maxChars: 18, font: "F2", fontSize: 7.2, color: COLOR_SLATE_900 },
      { header: "Tanggal", x: MARGIN_X + 252, maxChars: 12, font: "F1", fontSize: 7.2, color: COLOR_SLATE_700 },
      { header: "Berlaku Sampai", x: MARGIN_X + 310, maxChars: 12, font: "F1", fontSize: 7.2, color: COLOR_SLATE_700 },
      { header: "Total", x: MARGIN_X + 378, maxChars: 16, font: "F2", fontSize: 7.3, color: COLOR_SLATE_900, align: "right", width: 78 },
      { header: "Status", x: MARGIN_X + 470, maxChars: 10, font: "F2", fontSize: 7.3, color: COLOR_SLATE_700 },
    ],
    rows: quotations.map((d) => [
      d.quotation_number,
      d.permintaan_id
        ? `${formatRequestDisplayCode(d.permintaan_id)}${d.permintaan_title ? ` | ${d.permintaan_title}` : ""}`
        : "-",
      d.customer_name,
      formatTanggalIndo(d.quotation_date),
      d.valid_until ? formatTanggalIndo(d.valid_until) : "-",
      formatRupiah(d.total_amount),
      getQuotationStatusLabel(d.status),
    ]),
    emptyMessage: "Tidak ada data penawaran yang sesuai dengan filter pencarian.",
  });

  const dateSlug = exportedAt.toISOString().slice(0, 10);
  triggerPdfDownload(pdfBytes, `daftar-penawaran-araya-${dateSlug}.pdf`);
}

export function buildQuotationDetailPdfBytes(
  quotation: Quotation,
  exportedAt = new Date()
): Uint8Array {
  const validUntilLabel = quotation.valid_until
    ? formatTanggalIndo(quotation.valid_until)
    : "-";
  const phoneDisplay = normalizeInitialIndonesianPhone(quotation.customer_phone || "");
  const customerSegment = phoneDisplay
    ? `${quotation.customer_name} (${phoneDisplay})`
    : quotation.customer_name;

  const hasDiscount = Number(quotation.discount_amount || 0) > 0;
  const discountSegment = hasDiscount
    ? ` | Subtotal: ${formatRupiah(quotation.subtotal)} | Diskon: -${formatRupiah(quotation.discount_amount)}`
    : "";

  return buildTabularReportPdfBytes({
    subtitle: `Penawaran Resmi ${quotation.quotation_number} - Araya Business Hub`,
    filterSummaryLine: `Pelanggan: ${customerSegment} | Status: ${getQuotationStatusLabel(quotation.status)} | Tanggal: ${formatTanggalIndo(quotation.quotation_date)} | Berlaku s/d: ${validUntilLabel}${discountSegment}`,
    exportedAt,
    summaryCards: [
      { title: "NOMOR DOKUMEN", value: quotation.quotation_number, accent: COLOR_NAVY },
      hasDiscount
        ? { title: "SUBTOTAL / DISKON", value: `-${formatRupiah(quotation.discount_amount)}`, accent: COLOR_NAVY }
        : { title: "BERLAKU SAMPAI", value: validUntilLabel, accent: COLOR_NAVY },
      { title: "TOTAL PENAWARAN", value: formatRupiah(quotation.total_amount), accent: COLOR_TEAL, highlightValue: true },
    ],
    columns: [
      { header: "No", x: MARGIN_X + 4, maxChars: 4, font: "F1", fontSize: 8, color: COLOR_SLATE_500 },
      { header: "Jasa / Layanan", x: MARGIN_X + 28, maxChars: 34, font: "F2", fontSize: 8, color: COLOR_SLATE_900 },
      { header: "Jumlah", x: MARGIN_X + 236, maxChars: 14, font: "F1", fontSize: 8, color: COLOR_SLATE_700, align: "right", width: 70 },
      { header: "Harga Satuan", x: MARGIN_X + 320, maxChars: 16, font: "F1", fontSize: 8, color: COLOR_SLATE_700, align: "right", width: 90 },
      { header: "Subtotal", x: MARGIN_X + 424, maxChars: 16, font: "F2", fontSize: 8, color: COLOR_SLATE_900, align: "right", width: 95 },
    ],
    rows: quotation.items.map((item, idx) => [
      String(idx + 1),
      item.description ? `${item.name} - ${item.description}` : item.name,
      `${item.quantity} ${item.unit || "Paket"}`,
      formatRupiah(item.unit_price),
      formatRupiah(item.subtotal),
    ]),
    emptyMessage: "Belum ada item jasa pada penawaran ini.",
    ...(quotation.notes?.trim()
      ? {
          footerNote: {
            title: "Catatan untuk customer",
            body: quotation.notes.trim(),
          },
        }
      : {}),
  });
}

export function downloadQuotationDetailPdf(quotation: Quotation, exportedAt = new Date()): void {
  const pdfBytes = buildQuotationDetailPdfBytes(quotation, exportedAt);
  const safeDoc = quotation.quotation_number.replace(/[^a-zA-Z0-9-_]/g, "-");
  triggerPdfDownload(pdfBytes, `penawaran-${safeDoc}.pdf`);
}
