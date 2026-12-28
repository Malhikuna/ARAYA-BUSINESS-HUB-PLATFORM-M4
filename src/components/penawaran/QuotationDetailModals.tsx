"use client";

import React from "react";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";
import { QuotationEditModal } from "@/components/penawaran/QuotationEditModal";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { formatTanggalIndo, getQuotationStatusLabel } from "@/lib/data/mock-quotations";
import { downloadQuotationPdfFromApi } from "@/lib/data/quotation-workflow-api";

export interface QuotationDetailModalsProps {
  quotation: Quotation;
  isEditOpen: boolean;
  isApproveConfirmOpen: boolean;
  isExportOpen: boolean;
  previewDateLabel: string;
  onCloseEdit: () => void;
  onSaveEdit: (updated: Quotation, wasSent: boolean, itemsChanged: boolean) => void;
  onConfirmApprove: () => void;
  onCancelApprove: () => void;
  onCloseExport: () => void;
  onDownloadPdfError?: (message: string) => void;
}

export function QuotationDetailModals({
  quotation,
  isEditOpen,
  isApproveConfirmOpen,
  isExportOpen,
  previewDateLabel,
  onCloseEdit,
  onSaveEdit,
  onConfirmApprove,
  onCancelApprove,
  onCloseExport,
  onDownloadPdfError,
}: QuotationDetailModalsProps) {
  const validUntilLabel = quotation.valid_until ? formatTanggalIndo(quotation.valid_until) : "-";
  const phoneDisplay = normalizeInitialIndonesianPhone(quotation.customer_phone || "");
  const customerSegment = phoneDisplay
    ? `${quotation.customer_name} (${phoneDisplay})`
    : quotation.customer_name;

  return (
    <>
      <QuotationEditModal
        quotation={isEditOpen ? quotation : null}
        onClose={onCloseEdit}
        onSave={onSaveEdit}
      />

      <ConfirmationModal
        open={isApproveConfirmOpen}
        title="Customer sudah menyetujui penawaran ini?"
        subtitle={`Konfirmasi persetujuan customer untuk ${quotation.quotation_number}`}
        description="Pastikan customer telah menyatakan setuju melalui WhatsApp. Setelah disetujui, penawaran akan terkunci dan siap dibuatkan invoice."
        confirmLabel="Ya"
        variant="success"
        onConfirm={onConfirmApprove}
        onCancel={onCancelApprove}
      />

      <ExportPdfPreviewModal
        open={isExportOpen}
        title="Pratinjau dokumen PDF penawaran harga"
        documentSubtitle={`Penawaran Resmi ${quotation.quotation_number} — Araya Business Hub`}
        printedAtLabel={previewDateLabel}
        filters={[
          { label: "Pelanggan", value: customerSegment },
          { label: "Status", value: getQuotationStatusLabel(quotation.status) },
          { label: "Tanggal", value: formatTanggalIndo(quotation.quotation_date) },
          { label: "Berlaku s/d", value: validUntilLabel },
          ...(Number(quotation.discount_amount || 0) > 0
            ? [
                { label: "Subtotal", value: formatRupiah(quotation.subtotal) },
                { label: "Diskon", value: `-${formatRupiah(quotation.discount_amount)}` },
              ]
            : []),
        ]}
        summaryCards={[
          { label: "Nomor Dokumen", value: quotation.quotation_number, accent: "navy" },
          Number(quotation.discount_amount || 0) > 0
            ? {
                label: "Subtotal / Diskon",
                value: `-${formatRupiah(quotation.discount_amount)}`,
                accent: "navy",
              }
            : { label: "Berlaku Sampai", value: validUntilLabel, accent: "navy" },
          {
            label: "Total Penawaran",
            value: formatRupiah(quotation.total_amount),
            accent: "teal",
            highlightValue: true,
          },
        ]}
        columns={[
          { header: "No", className: "w-10 text-slate-500 font-mono" },
          { header: "Jasa / Layanan" },
          { header: "Jumlah", align: "right" },
          { header: "Harga Satuan", align: "right" },
          { header: "Subtotal", align: "right" },
        ]}
        rows={quotation.items.map((item, idx) => [
          String(idx + 1),
          item.description ? `${item.name} — ${item.description}` : item.name,
          `${item.quantity} ${item.unit || "Paket"}`,
          formatRupiah(item.unit_price),
          formatRupiah(item.subtotal),
        ])}
        footerNote={
          quotation.notes?.trim()
            ? { title: "Catatan untuk customer", body: quotation.notes.trim() }
            : undefined
        }
        totalItems={quotation.items.length}
        emptyMessage="Belum ada item jasa pada penawaran ini."
        itemLabel="Item"
        onClose={onCloseExport}
        onConfirmDownload={() => {
          void downloadQuotationPdfFromApi(quotation).then((res) => {
            if (!res.ok) onDownloadPdfError?.(res.message);
          });
          onCloseExport();
        }}
      />
    </>
  );
}
