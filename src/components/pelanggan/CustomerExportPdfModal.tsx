import React from "react";
import { Customer } from "@/types/customer";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { getCustomerPartnerInfo } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";

export interface CustomerExportPdfModalProps {
  open: boolean;
  isAdmin: boolean;
  filteredCustomers: Customer[];
  totalCount: number;
  activeCount: number;
  selectedPartnerId: string;
  selectedCity: string;
  searchTerm: string;
  previewDateLabel: string;
  onClose: () => void;
  onConfirmDownload: () => void;
}

/**
 * Modal pratinjau ekspor PDF daftar pelanggan.
 */
export function CustomerExportPdfModal({
  open,
  isAdmin,
  filteredCustomers,
  totalCount,
  activeCount,
  selectedPartnerId,
  selectedCity,
  searchTerm,
  previewDateLabel,
  onClose,
  onConfirmDownload,
}: CustomerExportPdfModalProps) {
  return (
    <ExportPdfPreviewModal
      open={open}
      title="Pratinjau laporan PDF daftar pelanggan"
      documentSubtitle="Laporan Daftar Pelanggan — Modul Penawaran & Tagihan Penjualan"
      printedAtLabel={previewDateLabel}
      filters={[
        ...(isAdmin
          ? [
              {
                label: "Partner",
                value:
                  selectedPartnerId === "Semua partner"
                    ? "Semua"
                    : partnerService.findVerifiedById(selectedPartnerId)?.nama_usaha || selectedPartnerId,
              },
            ]
          : []),
        { label: "Filter Kota", value: selectedCity },
        { label: "Cari", value: searchTerm.trim() ? `"${searchTerm.trim()}"` : "Semua" },
      ]}
      summaryCards={[
        { label: "Total Pelanggan Terdaftar", value: `${totalCount} Pelanggan`, accent: "navy" },
        { label: "Pelanggan Aktif", value: `${activeCount} Kontak WhatsApp aktif`, accent: "teal" },
        { label: "Data Terekspor (Sesuai Filter)", value: `${filteredCustomers.length} Data pelanggan`, accent: "navy", highlightValue: true },
      ]}
      columns={[
        { header: "No", className: "w-9 text-slate-500" },
        { header: "Nama Pelanggan", className: "font-bold text-slate-900" },
        ...(isAdmin ? [{ header: "Partner", className: "text-slate-700 whitespace-nowrap" }] : []),
        { header: "Nomor WhatsApp", className: "font-mono text-slate-700 whitespace-nowrap" },
        { header: "Email", className: "text-slate-700 break-all" },
        { header: "Alamat Lengkap", className: "text-slate-700" },
      ]}
      rows={filteredCustomers.map((item, idx) => [
        idx + 1,
        item.name,
        ...(isAdmin ? [getCustomerPartnerInfo(item).partnerName] : []),
        normalizeInitialIndonesianPhone(item.phone),
        item.email?.trim() && item.email.trim() !== "-" ? item.email.trim().toLowerCase() : "—",
        item.address?.trim() || "—",
      ])}
      emptyMessage="Tidak ada data pelanggan yang sesuai dengan filter pencarian."
      totalItems={filteredCustomers.length}
      itemLabel="pelanggan"
      onClose={onClose}
      onConfirmDownload={onConfirmDownload}
    />
  );
}
