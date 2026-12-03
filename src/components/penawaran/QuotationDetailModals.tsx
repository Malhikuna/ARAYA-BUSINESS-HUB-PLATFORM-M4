"use client";

import React from "react";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";
import { QuotationEditModal } from "@/components/penawaran/QuotationEditModal";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import { downloadQuotationDetailPdf } from "@/lib/export-quotation-pdf";

export interface QuotationDetailModalsProps {
  quotation: Quotation;
  isEditOpen: boolean;
  isApproveConfirmOpen: boolean;
  isExportOpen: boolean;
  previewDateLabel: string;
  onCloseEdit: () => void;
  onSaveEdit: (updated: Quotation, wasSent: boolean) => void;
  onConfirmApprove: () => void;
  onCancelApprove: () => void;
  onCloseExport: () => void;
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
}: QuotationDetailModalsProps) {
  return (
    <>
      <QuotationEditModal
        quotation={isEditOpen ? quotation : null}
        onClose={onCloseEdit}
        onSave={onSaveEdit}
      />

      <ConfirmationModal
        open={isApproveConfirmOpen}
        title="Tandai penawaran disetujui?"
        subtitle={`Konfirmasi persetujuan customer untuk ${quotation.quotation_number}`}
        description="Pastikan customer telah menyatakan setuju melalui WhatsApp. Setelah disetujui, penawaran akan terkunci dan siap dibuatkan invoice."
        confirmLabel="Ya, tandai disetujui"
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
          { label: "Nomor Dokumen", value: quotation.quotation_number },
          { label: "Pelanggan", value: quotation.customer_name },
        ]}
        summaryCards={[
          { label: "Total Entri Item", value: `${quotation.items.length} Item`, accent: "navy" },
          {
            label: "Estimasi Total",
            value: formatRupiah(quotation.total_amount),
            accent: "teal",
            highlightValue: true,
          },
        ]}
        columns={[
          { header: "Item" },
          { header: "Jumlah", align: "right" },
          { header: "Harga Satuan", align: "right" },
          { header: "Subtotal", align: "right" },
        ]}
        rows={quotation.items.map((item) => [
          item.name,
          `${item.quantity} ${item.unit || "Unit"}`,
          formatRupiah(item.unit_price),
          formatRupiah(item.subtotal),
        ])}
        totalItems={quotation.items.length}
        itemLabel="Item"
        onClose={onCloseExport}
        onConfirmDownload={() => {
          downloadQuotationDetailPdf(quotation);
          onCloseExport();
        }}
      />
    </>
  );
}
