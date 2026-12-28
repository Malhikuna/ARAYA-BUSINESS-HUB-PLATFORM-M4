"use client";

import React, { useState, useEffect, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, Clock } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { ToastNotification, ToastStatus, ToastVariant } from "@/components/common/ToastNotification";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { QuotationDetailHeader } from "@/components/penawaran/QuotationDetailHeader";
import { QuotationDetailInfoCard } from "@/components/penawaran/QuotationDetailInfoCard";
import { QuotationDetailSidebar } from "@/components/penawaran/QuotationDetailSidebar";
import { QuotationDetailModals } from "@/components/penawaran/QuotationDetailModals";
import { QuotationPrintDocument } from "@/components/penawaran/QuotationPrintDocument";
import { QuotationPartnerApprovedBanner } from "@/components/penawaran/QuotationPartnerApprovedBanner";
import { useDevRole } from "@/lib/auth/dev-role";
import { Quotation } from "@/types/quotation";
import {
  getCachedDbQuotations,
  saveDbQuotationsCache,
  formatWaktuPembaruan,
  formatTanggalIndo,
  normalizeQuotationStatus,
} from "@/lib/data/mock-quotations";
import {
  approveQuotationByPartnerApi,
  fetchPartnerQuotationDetailResultApi,
  isUuid,
  sendQuotationViaWhatsAppApi,
  updateQuotationViaApi,
} from "@/lib/data/quotation-workflow-api";
import { convertQuotationToInvoiceApi } from "@/lib/data/invoice-order-api";

const emptySubscribe = () => () => {};

function LihatPenawaranContent() {
  const router = useRouter();
  const params = useParams();
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const { activeRole, profile } = useDevRole();
  const quotationId = typeof params?.id === "string" ? decodeURIComponent(params.id) : "";
  const fetchKey = `${quotationId}:${activeRole}`;

  const cachedItem = isMounted && quotationId
    ? (getCachedDbQuotations() || []).find(
        (q) =>
          q.id.toLowerCase() === quotationId.toLowerCase() ||
          q.quotation_number.toLowerCase() === quotationId.toLowerCase()
      ) || null
    : null;

  const [apiState, setApiState] = useState<{
    forKey: string;
    item: Quotation | null;
    forbidden: boolean;
    message?: string;
  }>({
    forKey: "",
    item: null,
    forbidden: false,
  });
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isApproveConfirmOpen, setIsApproveConfirmOpen] = useState(false);
  const [isSendingWa, setIsSendingWa] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isConvertingInvoice, setIsConvertingInvoice] = useState(false);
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
    variant: ToastVariant;
  }>({ status: "hidden", title: "", description: "", variant: "success" });

  const resolvedApi = apiState.forKey === fetchKey ? apiState : null;
  const isLoadingApi = isMounted && Boolean(quotationId) && !resolvedApi;
  const quotation = resolvedApi?.forbidden ? null : (resolvedApi?.item || null) || cachedItem;

  const syncQuotationState = (next: Quotation) => {
    setApiState({ forKey: fetchKey, item: next, forbidden: false });
    const cached = getCachedDbQuotations();
    if (cached) {
      const updatedCache = cached.some((c) => c.id === next.id)
        ? cached.map((c) => (c.id === next.id ? next : c))
        : [next, ...cached];
      saveDbQuotationsCache(updatedCache);
    }
  };

  useEffect(() => {
    if (!isMounted || !quotationId) return;
    let active = true;
    fetchPartnerQuotationDetailResultApi(quotationId)
      .then((res) => {
        if (!active) return;
        setApiState({
          forKey: fetchKey,
          item: res.ok ? res.item : null,
          forbidden: !res.ok && res.status === 403,
          message: !res.ok ? res.message : undefined,
        });
      })
      .catch(() => {
        if (active) setApiState({ forKey: fetchKey, item: null, forbidden: false });
      });
    return () => {
      active = false;
    };
  }, [isMounted, quotationId, fetchKey]);

  if (!isMounted || (isLoadingApi && !quotation)) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat rincian penawaran...</p>
      </div>
    );
  }

  if (resolvedApi?.forbidden) {
    return (
      <AccessRestrictedCard
        title="Data Milik Partner Lain"
        description={resolvedApi.message || "Anda tidak memiliki izin untuk mengakses penawaran milik partner lain."}
        roleLabel={profile.roleLabel}
        backHref="/penawaran"
        backLabel="Kembali ke Daftar Penawaran"
        breadcrumbItems={[{ label: "Penawaran", href: "/penawaran" }, { label: "Akses Dibatasi" }]}
      />
    );
  }

  if (!quotation) {
    return (
      <div className="space-y-6 pb-12">
        <Breadcrumb items={[{ label: "Penawaran", href: "/penawaran" }, { label: "Tidak Ditemukan" }]} />
        <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-8 space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-heading font-bold text-slate-900">Penawaran Tidak Ditemukan</h2>
            <p className="text-xs text-slate-500 mt-1">Data penawaran dengan nomor &ldquo;{quotationId}&rdquo; tidak ditemukan.</p>
          </div>
          <Link href="/penawaran" className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#19376d] text-white text-xs font-semibold hover:bg-[#122852] transition-colors">
            Kembali ke daftar penawaran
          </Link>
        </div>
      </div>
    );
  }

  const canonicalStatus = normalizeQuotationStatus(quotation.status);
  const isDraft = canonicalStatus === "DRAFT";
  const isApproved = canonicalStatus === "APPROVED";

  const showToast = (title: string, description: string, variant: ToastVariant = "success") => {
    setToastState({ status: "visible", title, description, variant });
  };

  // Aksi Kirim / Kirim Ulang ke WhatsApp (UC-04 / M4-US2-AC5): idempotent 200 tanpa menimpa sent_at
  const handleSendToWhatsApp = async () => {
    if (isSendingWa) return;
    setIsSendingWa(true);
    try {
      const result = await sendQuotationViaWhatsAppApi(quotation, profile.name);
      if (!result.ok) {
        showToast("Gagal mengirim ke WhatsApp", result.message, "error");
        return;
      }

      syncQuotationState(result.data);
      if (result.whatsappUrl) {
        window.open(result.whatsappUrl, "_blank", "noopener,noreferrer");
      }
      showToast(
        isDraft ? "Penawaran terkirim" : "Tautan WhatsApp dibuka",
        isDraft
          ? `Status ${quotation.quotation_number} diperbarui ke Terkirim dan tautan WhatsApp dibuka.`
          : `Penawaran ${quotation.quotation_number} dikirim ulang melalui WhatsApp.`
      );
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
        showToast("Gagal Menandai Disetujui", result.message, "error");
        return;
      }
      syncQuotationState(result.data);
      showToast(
        "Penawaran disetujui",
        `${quotation.quotation_number} telah ditandai disetujui. Invoice sekarang dapat dibuat.`
      );
    } finally {
      setIsApproving(false);
    }
  };

  // Aksi Buat Invoice (UC-06: Hanya aktif jika status DISETUJUI & belum memiliki invoice)
  const handleCreateInvoice = async () => {
    if (!isApproved) {
      setShowInvoiceAlert(true);
      setAlertKey((prev) => prev + 1);
      return;
    }
    if (quotation.invoice_id) {
      router.push(`/invoice/lihat/${encodeURIComponent(quotation.invoice_id)}`);
      return;
    }
    if (isConvertingInvoice) return;
    if (isUuid(quotation.id)) {
      setIsConvertingInvoice(true);
      try {
        const result = await convertQuotationToInvoiceApi(quotation.id);
        if (!result.ok) {
          showToast("Gagal Menerbitkan Invoice", result.message, "error");
          return;
        }
        syncQuotationState({
          ...quotation,
          invoice_id: result.invoice.id,
          invoice_number: result.invoice.invoice_number,
          invoice_status: result.invoice.status,
        });
        try {
          sessionStorage.setItem("araya_invoice_created_toast", result.invoice.invoice_number || "1");
        } catch {
          /* ignore storage errors */
        }
        router.push(`/invoice/lihat/${encodeURIComponent(result.invoice.id)}`);
      } finally {
        setIsConvertingInvoice(false);
      }
      return;
    }
    router.push(`/invoice?quotation_id=${quotation.id}`);
  };

  const handleSaveEdit = async (updated: Quotation, wasSent: boolean, itemsChanged: boolean) => {
    const result = await updateQuotationViaApi(updated, fetch, { includeItems: itemsChanged });
    if (!result.ok) {
      showToast("Gagal Menyimpan Perubahan", result.message, "error");
      return;
    }
    syncQuotationState(result.data);
    setIsEditOpen(false);
    showToast(
      wasSent ? "Penawaran Kembali ke Draf" : "Perubahan Disimpan",
      wasSent
        ? `Revisi ${result.data.quotation_number} tersimpan sebagai Draf. Unduh PDF baru dan kirim ulang via WhatsApp.`
        : `Dokumen penawaran ${result.data.quotation_number} berhasil diperbarui.`
    );
  };

  const createdTimestamp = quotation.created_at || quotation.createdAt;
  const updatedTimestamp = quotation.updated_at || createdTimestamp;
  const approvedAtLabel = quotation.approved_at || quotation.updated_at
    ? formatWaktuPembaruan(quotation.approved_at || quotation.updated_at)
    : undefined;
  const headerTimestampLabel = isDraft
    ? createdTimestamp ? `Dibuat: ${formatWaktuPembaruan(createdTimestamp)}` : `Dibuat: ${formatTanggalIndo(quotation.quotation_date)}`
    : updatedTimestamp ? `Terakhir diperbarui: ${formatWaktuPembaruan(updatedTimestamp)}` : `Tanggal: ${formatTanggalIndo(quotation.quotation_date)}`;

  return (
    <>
      <div className="space-y-6 pb-12 print:hidden">
        <ToastNotification
          status={toastState.status}
          title={toastState.title}
          description={toastState.description}
          variant={toastState.variant}
          onDismiss={() => setToastState((prev) => ({ ...prev, status: "hidden" }))}
        />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <Breadcrumb items={[{ label: "Penawaran", href: "/penawaran" }, { label: `Penawaran ${quotation.quotation_number}` }]} separator="/" className="mb-0" />
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{headerTimestampLabel}</span>
          </div>
        </div>

        <BackLink href="/penawaran" label="Kembali ke daftar penawaran" />

        <QuotationDetailHeader
          quotationNumber={quotation.quotation_number}
          canonicalStatus={canonicalStatus}
          invoiceId={quotation.invoice_id}
          invoiceNumber={quotation.invoice_number}
          isSendingWa={isSendingWa}
          isApproving={isApproving}
          isConvertingInvoice={isConvertingInvoice}
          onEdit={() => setIsEditOpen(true)}
          onDownloadPdf={() => setIsExportOpen(true)}
          onMarkApproved={() => setIsApproveConfirmOpen(true)}
          onCreateInvoice={() => void handleCreateInvoice()}
          onSendWhatsApp={() => void handleSendToWhatsApp()}
        />

        {isApproved && (
          <QuotationPartnerApprovedBanner
            customerName={quotation.customer_name}
            approvedAtLabel={approvedAtLabel}
            invoiceId={quotation.invoice_id}
            invoiceNumber={quotation.invoice_number}
            isConvertingInvoice={isConvertingInvoice}
            onCreateInvoice={() => void handleCreateInvoice()}
          />
        )}

        <FormAlertBanner
          key={alertKey}
          visible={showInvoiceAlert}
          title="Invoice belum dapat dibuat"
          description="Invoice belum dapat dibuat. Penawaran belum disetujui customer."
          autoDismissMs={5000}
          onClose={() => setShowInvoiceAlert(false)}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <QuotationDetailInfoCard quotation={quotation} />
          </div>

          <div className="lg:col-span-4">
            <QuotationDetailSidebar
              quotation={quotation}
              isSendingWa={isSendingWa}
              isConvertingInvoice={isConvertingInvoice}
              onSendToWhatsApp={() => void handleSendToWhatsApp()}
              onCreateInvoice={() => void handleCreateInvoice()}
              onDownloadPdf={() => setIsExportOpen(true)}
              onPrint={() => window.print()}
            />
          </div>
        </div>

        <QuotationDetailModals
          quotation={quotation}
          isEditOpen={isEditOpen}
          isApproveConfirmOpen={isApproveConfirmOpen}
          isExportOpen={isExportOpen}
          previewDateLabel={previewDateLabel}
          onCloseEdit={() => setIsEditOpen(false)}
          onSaveEdit={(updated, wasSent, itemsChanged) => void handleSaveEdit(updated, wasSent, itemsChanged)}
          onConfirmApprove={() => void handleConfirmApprove()}
          onCancelApprove={() => setIsApproveConfirmOpen(false)}
          onCloseExport={() => setIsExportOpen(false)}
          onDownloadPdfError={(msg) => showToast("Gagal Mengunduh PDF", msg, "error")}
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
