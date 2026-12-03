"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { Clock } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";
import { QuotationDetailHeader } from "@/components/penawaran/QuotationDetailHeader";
import { QuotationDetailInfoCard } from "@/components/penawaran/QuotationDetailInfoCard";
import { QuotationDetailSidebar } from "@/components/penawaran/QuotationDetailSidebar";
import { QuotationPrintDocument } from "@/components/penawaran/QuotationPrintDocument";
import { QuotationEditModal } from "@/components/penawaran/QuotationEditModal";
import { QuotationPartnerApprovedBanner } from "@/components/penawaran/QuotationPartnerApprovedBanner";
import { useDevRole } from "@/lib/auth/dev-role";
import { downloadQuotationDetailPdf } from "@/lib/export-quotation-pdf";
import { Quotation } from "@/types/quotation";
import { formatRupiah } from "@/lib/format";
import {
  findQuotationById,
  formatWaktuPembaruan,
  formatTanggalIndo,
  normalizeQuotationStatus,
} from "@/lib/data/mock-quotations";
import {
  approveQuotationByPartnerApi,
  fetchPartnerQuotationDetailApi,
  isUuid,
  sendQuotationViaWhatsAppApi,
  updateQuotationViaApi,
} from "@/lib/data/quotation-workflow-api";
import { convertQuotationToInvoiceApi } from "@/lib/data/invoice-order-api";

function LihatPenawaranContent() {
  const router = useRouter();
  const params = useParams();
  const { profile } = useDevRole();
  const quotationId = typeof params?.id === "string" ? params.id : "";

  const [quotation, setQuotation] = useState<Quotation | null>(() =>
    quotationId ? findQuotationById(quotationId) : null
  );
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isApproveConfirmOpen, setIsApproveConfirmOpen] = useState(false);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [previewDateLabel] = useState<string>(() =>
    typeof window === "undefined"
      ? ""
      : new Date().toLocaleDateString("id-ID", { dateStyle: "long" })
  );
  const [showInvoiceAlert, setShowInvoiceAlert] = useState(false);
  const [alertKey, setAlertKey] = useState(0);
  const [toastState, setToastState] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({
    status: "hidden",
    title: "",
    description: "",
  });

  useEffect(() => {
    if (quotationId) {
      fetchPartnerQuotationDetailApi(quotationId).then((dbItem) => {
        if (dbItem) setQuotation(dbItem);
      });
    }
  }, [quotationId]);

  if (!quotation) {
    return (
      <div className="space-y-6 pb-12">
        <Breadcrumb items={[{ label: "Penawaran", href: "/penawaran" }, { label: "Tidak Ditemukan" }]} />
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-100">
          <p className="text-sm font-semibold text-slate-600">
            Penawaran harga tidak ditemukan.
          </p>
        </div>
      </div>
    );
  }

  const canonicalStatus = normalizeQuotationStatus(quotation.status);
  const isDraft = canonicalStatus === "DRAFT";
  const isApproved = canonicalStatus === "APPROVED";

  // Aksi Kirim / Kirim Ulang ke WhatsApp (UC-04 / M4-US2-AC5):
  // Selalu memanggil POST /send-whatsapp (idempotent 200 saat sudah Terkirim tanpa menimpa sent_at).
  const handleSendToWhatsApp = async () => {
    if (isSendingWa) return;
    setIsSendingWa(true);
    try {
      const result = await sendQuotationViaWhatsAppApi(quotation, profile.name);
      if (!result.ok) {
        setToastState({
          status: "visible",
          title: "Gagal mengirim ke WhatsApp",
          description: result.message,
        });
        return;
      }

      setQuotation(result.data);
      if (result.whatsappUrl) {
        window.open(result.whatsappUrl, "_blank", "noopener,noreferrer");
      }
      setToastState({
        status: "visible",
        title: isDraft ? "Penawaran Terkirim" : "Tautan WhatsApp Dibuka",
        description: isDraft
          ? `Status ${quotation.quotation_number} diperbarui ke Terkirim dan tautan WhatsApp dibuka.`
          : `Penawaran ${quotation.quotation_number} dikirim ulang melalui WhatsApp.`,
      });
    } finally {
      setIsSendingWa(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (isApproving) return;
    setIsApproveConfirmOpen(false);
    setIsApproving(true);
    try {
      const result = await approveQuotationByPartnerApi(quotation);
      if (!result.ok) {
        setToastState({
          status: "visible",
          title: "Gagal Menandai Disetujui",
          description: result.message,
        });
        return;
      }
      setQuotation(result.data);
      setToastState({
        status: "visible",
        title: "Penawaran Disetujui",
        description: `${quotation.quotation_number} telah ditandai disetujui. Invoice sekarang dapat diterbitkan.`,
      });
    } finally {
      setIsApproving(false);
    }
  };

  // Aksi Buat Invoice (UC-06: Hanya aktif jika status DISETUJUI)
  const handleCreateInvoice = async () => {
    if (!isApproved) {
      setShowInvoiceAlert(true);
      setAlertKey((prev) => prev + 1);
      return;
    }
    if (isUuid(quotation.id)) {
      const result = await convertQuotationToInvoiceApi(quotation.id);
      if (!result.ok) {
        setToastState({
          status: "visible",
          title: "Gagal Menerbitkan Invoice",
          description: result.message,
        });
        return;
      }
      router.push(`/invoice/lihat/${encodeURIComponent(result.invoice.id)}`);
      return;
    }
    router.push(`/invoice?quotation_id=${quotation.id}`);
  };

  const handleSaveEdit = async (updated: Quotation, wasSent: boolean) => {
    const result = await updateQuotationViaApi(updated);
    if (!result.ok) {
      setToastState({
        status: "visible",
        title: "Gagal Menyimpan Perubahan",
        description: result.message,
      });
      return;
    }
    setQuotation(result.data);
    setIsEditOpen(false);
    setToastState({
      status: "visible",
      title: wasSent ? "Penawaran Kembali ke Draf" : "Perubahan Disimpan",
      description: wasSent
        ? `Revisi ${result.data.quotation_number} tersimpan sebagai Draf. Unduh PDF baru dan kirim ulang via WhatsApp.`
        : `Dokumen penawaran ${result.data.quotation_number} berhasil diperbarui.`,
    });
  };

  const createdTimestamp = quotation.created_at || quotation.createdAt;
  const updatedTimestamp = quotation.updated_at || createdTimestamp;
  const approvedAtLabel = quotation.approved_at || quotation.updated_at
    ? formatWaktuPembaruan(quotation.approved_at || quotation.updated_at)
    : undefined;

  return (
    <>
      <div className="space-y-6 pb-12 print:hidden">
        <ToastNotification
          status={toastState.status}
          title={toastState.title}
          description={toastState.description}
          onDismiss={() => setToastState((prev) => ({ ...prev, status: "hidden" }))}
        />

        {/* Top Bar: Breadcrumb di kiri, Waktu dibuat di kanan */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <Breadcrumb
            items={[
              { label: "Penawaran", href: "/penawaran" },
              { label: `Penawaran ${quotation.quotation_number}` },
            ]}
            separator="/"
            className="mb-0"
          />
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {isDraft
                ? createdTimestamp
                  ? `Dibuat: ${formatWaktuPembaruan(createdTimestamp)}`
                  : `Dibuat: ${formatTanggalIndo(quotation.quotation_date)}`
                : updatedTimestamp
                ? `Terakhir diperbarui: ${formatWaktuPembaruan(updatedTimestamp)}`
                : `Tanggal: ${formatTanggalIndo(quotation.quotation_date)}`}
            </span>
          </div>
        </div>

        <BackLink href="/penawaran" label="Kembali ke daftar penawaran" />

        {/* Header Halaman & Tombol Aksi Partner Jasa */}
        <QuotationDetailHeader
          quotationNumber={quotation.quotation_number}
          canonicalStatus={canonicalStatus}
          isSendingWa={isSendingWa}
          isApproving={isApproving}
          onEdit={() => setIsEditOpen(true)}
          onMarkApproved={() => setIsApproveConfirmOpen(true)}
          onCreateInvoice={() => void handleCreateInvoice()}
          onSendWhatsApp={() => void handleSendToWhatsApp()}
        />

        {/* Banner Hijau Partner Jasa saat Customer telah menyetujui penawaran (UC-05 -> UC-06) */}
        {isApproved && (
          <QuotationPartnerApprovedBanner
            customerName={quotation.customer_name}
            approvedAtLabel={approvedAtLabel}
            onCreateInvoice={() => void handleCreateInvoice()}
          />
        )}

        {/* Banner Peringatan: Invoice Belum Dapat Dibuat */}
        <FormAlertBanner
          key={alertKey}
          visible={showInvoiceAlert}
          title="Invoice belum dapat dibuat"
          description={"Penawaran belum disetujui.\nSetujui penawaran terlebih dahulu."}
          autoDismissMs={5000}
          onClose={() => setShowInvoiceAlert(false)}
        />

        {/* Grid Layout Detail 2 Kolom (8 vs 4) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <QuotationDetailInfoCard quotation={quotation} />
          </div>

          <div className="lg:col-span-4">
            <QuotationDetailSidebar
              quotation={quotation}
              isSendingWa={isSendingWa}
              onSendToWhatsApp={() => void handleSendToWhatsApp()}
              onCreateInvoice={() => void handleCreateInvoice()}
              onDownloadPdf={() => setIsExportOpen(true)}
              onPrint={() => window.print()}
            />
          </div>
        </div>

        {/* Modal Ubah / Revisi Penawaran */}
        <QuotationEditModal
          quotation={isEditOpen ? quotation : null}
          onClose={() => setIsEditOpen(false)}
          onSave={(updated, wasSent) => void handleSaveEdit(updated, wasSent)}
        />

        {/* Modal Konfirmasi Tandai Disetujui (Partner mencatat persetujuan WA customer) */}
        <ConfirmationModal
          open={isApproveConfirmOpen}
          title="Tandai penawaran disetujui?"
          subtitle={`Konfirmasi persetujuan customer untuk ${quotation.quotation_number}`}
          description="Pastikan customer telah menyatakan setuju melalui WhatsApp. Setelah disetujui, penawaran akan terkunci dan siap dibuatkan invoice."
          confirmLabel="Ya, tandai disetujui"
          variant="success"
          onConfirm={() => void handleConfirmApprove()}
          onCancel={() => setIsApproveConfirmOpen(false)}
        />

        {/* Modal Ekspor PDF */}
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
            { label: "Estimasi Total", value: formatRupiah(quotation.total_amount), accent: "teal", highlightValue: true },
          ]}
          columns={[
            { header: "Item" },
            { header: "Jumlah", align: "right" },
            { header: "Harga Satuan", align: "right" },
            { header: "Subtotal", align: "right" },
          ]}
          rows={quotation.items.map((i) => [
            i.name,
            `${i.quantity} ${i.unit || "Unit"}`,
            formatRupiah(i.unit_price),
            formatRupiah(i.subtotal),
          ])}
          totalItems={quotation.items.length}
          itemLabel="Item"
          onClose={() => setIsExportOpen(false)}
          onConfirmDownload={() => {
            downloadQuotationDetailPdf(quotation);
            setIsExportOpen(false);
          }}
        />
      </div>

      <QuotationPrintDocument quotation={quotation} />
    </>
  );
}

export default function LihatPenawaranPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Memuat rincian penawaran...</div>}>
      <LihatPenawaranContent />
    </Suspense>
  );
}
