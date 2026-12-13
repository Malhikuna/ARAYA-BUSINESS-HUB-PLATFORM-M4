import { Customer } from "@/types/customer";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { getCustomerPartnerInfo } from "@/lib/auth/dev-role";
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

export interface CustomerPdfExportOptions {
  customers: Customer[];
  totalRegistered: number;
  activeCustomers: number;
  searchTerm: string;
  isAdmin?: boolean;
  selectedPartnerId?: string;
  exportedAt?: Date;
}

/**
 * Menghasilkan dokumen PDF 1.4 standar (A4 Portrait) berisi laporan daftar pelanggan.
 */
export function buildCustomerReportPdfBytes(
  options: CustomerPdfExportOptions
): Uint8Array {
  const {
    customers,
    totalRegistered,
    activeCustomers,
    searchTerm,
    isAdmin = false,
    selectedPartnerId = "Semua partner",
    exportedAt = new Date(),
  } = options;

  const hasActiveFilter =
    Boolean(searchTerm.trim()) ||
    (isAdmin && selectedPartnerId !== "Semua partner");
  const filterSearchLabel = searchTerm.trim() ? `"${searchTerm.trim()}"` : "Semua";
  const partnerFilterLabel =
    selectedPartnerId === "Semua partner"
      ? "Semua"
      : partnerService.findVerifiedById(selectedPartnerId)?.nama_usaha || selectedPartnerId;
  const filterPrefix = isAdmin ? `Partner: ${partnerFilterLabel} | ` : "";

  const columns = isAdmin
    ? [
        { header: "No", x: MARGIN_X + 3, maxChars: 3, font: "F1" as const, fontSize: 7.5, color: COLOR_SLATE_500 },
        { header: "Nama Pelanggan", x: MARGIN_X + 20, maxChars: 18, font: "F2" as const, fontSize: 7.6, color: COLOR_SLATE_900 },
        { header: "Partner", x: MARGIN_X + 112, maxChars: 16, font: "F1" as const, fontSize: 7.4, color: COLOR_SLATE_700 },
        { header: "Nomor WhatsApp", x: MARGIN_X + 190, maxChars: 17, font: "F3" as const, fontSize: 7.2, color: COLOR_SLATE_700 },
        { header: "Email", x: MARGIN_X + 276, maxChars: 27, font: "F1" as const, fontSize: 7.4, color: COLOR_SLATE_700 },
        { header: "Alamat Lengkap", x: MARGIN_X + 394, maxChars: 25, font: "F1" as const, fontSize: 7.4, color: COLOR_SLATE_700 },
      ]
    : [
        { header: "No", x: MARGIN_X + 4, maxChars: 4, font: "F1" as const, fontSize: 8, color: COLOR_SLATE_500 },
        { header: "Nama Pelanggan", x: MARGIN_X + 26, maxChars: 22, font: "F2" as const, fontSize: 8, color: COLOR_SLATE_900 },
        { header: "Nomor WhatsApp", x: MARGIN_X + 148, maxChars: 18, font: "F3" as const, fontSize: 7.6, color: COLOR_SLATE_700 },
        { header: "Email", x: MARGIN_X + 242, maxChars: 29, font: "F1" as const, fontSize: 7.6, color: COLOR_SLATE_700 },
        { header: "Alamat Lengkap", x: MARGIN_X + 370, maxChars: 29, font: "F1" as const, fontSize: 7.6, color: COLOR_SLATE_700 },
      ];

  const rows = customers.map((cust, idx) =>
    isAdmin
      ? [
          String(idx + 1),
          cust.name,
          getCustomerPartnerInfo(cust).partnerName,
          normalizeInitialIndonesianPhone(cust.phone),
          cust.email?.trim() && cust.email.trim() !== "-" ? cust.email.trim().toLowerCase() : "-",
          cust.address?.trim() || "-",
        ]
      : [
          String(idx + 1),
          cust.name,
          normalizeInitialIndonesianPhone(cust.phone),
          cust.email?.trim() && cust.email.trim() !== "-" ? cust.email.trim().toLowerCase() : "-",
          cust.address?.trim() || "-",
        ]
  );

  return buildTabularReportPdfBytes({
    subtitle:
      "Laporan Daftar Pelanggan - Modul Penawaran & Tagihan Penjualan",
    filterSummaryLine: `${filterPrefix}Cari: ${filterSearchLabel}`,
    exportedAt,
    summaryCards: [
      {
        title: "TOTAL PELANGGAN TERDAFTAR",
        value: `${totalRegistered} Pelanggan`,
        accent: COLOR_NAVY,
      },
      {
        title: "PELANGGAN AKTIF",
        value: `${activeCustomers} Kontak WhatsApp aktif`,
        accent: COLOR_TEAL,
      },
      {
        title: "DATA TEREKSPOR (SESUAI FILTER)",
        value: `${customers.length} Data pelanggan`,
        accent: COLOR_NAVY,
        highlightValue: true,
      },
    ],
    columns,
    rows,
    emptyMessage: hasActiveFilter
      ? "Tidak ada data pelanggan yang sesuai dengan filter pencarian."
      : "Belum ada data pelanggan.",
  });
}

export function downloadCustomerReportPdf(
  options: CustomerPdfExportOptions
): void {
  const pdfBytes = buildCustomerReportPdfBytes(options);
  const dateSlug = (options.exportedAt || new Date())
    .toISOString()
    .slice(0, 10);

  triggerPdfDownload(pdfBytes, `daftar-pelanggan-araya-${dateSlug}.pdf`);
}
