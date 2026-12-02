"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";
import { QuotationMetricCards } from "@/components/penawaran/QuotationMetricCards";
import { QuotationFilterBar } from "@/components/penawaran/QuotationFilterBar";
import { QuotationTable } from "@/components/penawaran/QuotationTable";
import { formatRupiah } from "@/lib/format";
import { Quotation, QuotationFilterStatus } from "@/types/quotation";
import {
  initialQuotations,
  getStoredQuotations,
  subscribeQuotationStorage,
  formatTanggalIndo,
  normalizeQuotationStatus,
  getQuotationStatusLabel,
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
} from "@/lib/data/mock-quotations";
import {
  fetchPartnerQuotationsApi,
  updateQuotationViaApi,
} from "@/lib/data/quotation-workflow-api";
import { downloadQuotationListPdf } from "@/lib/export-quotation-pdf";
import { QuotationEditModal } from "@/components/penawaran/QuotationEditModal";
import { matchesQuotationQuery } from "@/lib/search-matchers";

const ITEMS_PER_PAGE = 10;

/**
 * Halaman utama Daftar Penawaran (PRD v4.2: status Draf/Terkirim/Disetujui, tanpa hapus Draf).
 */
export default function PenawaranPage() {
  const [quotations, setQuotations] = useState<Quotation[]>(initialQuotations);
  const [quotationToEdit, setQuotationToEdit] = useState<Quotation | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<QuotationFilterStatus>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [previewDateLabel, setPreviewDateLabel] = useState<string>("");
  const [toastState, setToastState] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({
    status: "hidden",
    title: "",
    description: "",
  });

  const handleSaveEdit = async (updated: Quotation, wasSent: boolean) => {
    const result = await updateQuotationViaApi(updated);
    if (!result.ok) {
      setToastState({
        status: "visible",
        title: "Gagal Memperbarui Penawaran",
        description: result.message,
      });
      return;
    }
    setQuotations((prev) => prev.map((item) => (item.id === result.data.id ? result.data : item)));
    setQuotationToEdit(null);
    setToastState({
      status: "visible",
      title: wasSent ? "Penawaran Kembali ke Draf" : "Perubahan Disimpan",
      description: wasSent
        ? `Revisi ${result.data.quotation_number} tersimpan. Status kembali ke Draf — unduh PDF terbaru lalu kirim ulang lewat WhatsApp.`
        : `Data penawaran ${result.data.quotation_number} berhasil diperbarui.`,
    });
  };

  useEffect(() => {
    // 1. Sinkronkan data dari client storage & tanggal hari ini
    const timer = window.setTimeout(() => {
      setQuotations(getStoredQuotations());
      setPreviewDateLabel(new Date().toLocaleDateString("id-ID", { dateStyle: "long" }));

      // 2. Cek flash toast notification dari session storage
      try {
        const toastType = sessionStorage.getItem(QUOTATION_TOAST_TYPE_KEY);
        const toastNum = sessionStorage.getItem(QUOTATION_TOAST_NUMBER_KEY);
        if (toastType === "created" || toastType === "draft") {
          sessionStorage.removeItem(QUOTATION_TOAST_TYPE_KEY);
          sessionStorage.removeItem(QUOTATION_TOAST_NUMBER_KEY);
          setToastState({
            status: "visible",
            title: toastNum
              ? `Penawaran ${toastNum} tersimpan sebagai draf.`
              : "Penawaran tersimpan sebagai draf.",
            description: "Penawaran siap ditinjau dan dikirimkan ke WhatsApp customer.",
          });
        } else if (toastType === "approved") {
          sessionStorage.removeItem(QUOTATION_TOAST_TYPE_KEY);
          setToastState({
            status: "visible",
            title: "Penawaran disetujui",
            description: "Invoice sekarang dapat dibuat.",
          });
        }
      } catch {
        // ignore
      }
    }, 0);

    // 3. Ambil data resmi dari database PostgreSQL untuk Partner Jasa
    fetchPartnerQuotationsApi().then((dbList) => {
      if (dbList.length > 0) {
        setQuotations(dbList);
      }
    });

    const unsubscribe = subscribeQuotationStorage(() => {
      setQuotations(getStoredQuotations());
    });

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const metrics = useMemo(() => {
    const draf = quotations.filter((q) => normalizeQuotationStatus(q.status) === "DRAFT").length;
    const terkirim = quotations.filter((q) => normalizeQuotationStatus(q.status) === "SENT").length;
    const disetujui = quotations.filter((q) => normalizeQuotationStatus(q.status) === "APPROVED").length;
    return { draf, terkirim, disetujui };
  }, [quotations]);

  const filteredData = useMemo(() => {
    const list = quotations.filter((item) => {
      const matchesSearch = matchesQuotationQuery(item, searchQuery);
      const canonical = normalizeQuotationStatus(item.status);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "DRAFT" && canonical === "DRAFT") ||
        ((statusFilter === "SENT" || statusFilter === "PENDING_APPROVAL") && canonical === "SENT") ||
        (statusFilter === "APPROVED" && canonical === "APPROVED");

      return matchesSearch && matchesStatus;
    });

    // Urutan: Dokumen baru (isNew) di paling atas, kemudian diurutkan berdasarkan tanggal terbaru
    return list.sort((a, b) => {
      if (a.isNew && !b.isNew) return -1;
      if (!a.isNew && b.isNew) return 1;
      const dateCompare = (b.quotation_date || "").localeCompare(a.quotation_date || "");
      if (dateCompare !== 0) return dateCompare;
      return (b.quotation_number || "").localeCompare(a.quotation_number || "");
    });
  }, [quotations, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredData.length);
  const currentData = filteredData.slice(startIndex, endIndex);

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notifikasi Sukses */}
      <ToastNotification
        status={toastState.status}
        title={toastState.title}
        description={toastState.description}
        onDismiss={() => setToastState((prev) => ({ ...prev, status: "hidden" }))}
      />

      {/* Breadcrumb Navigasi */}
      <Breadcrumb items={[{ label: "Penawaran" }]} />

      {/* Header Halaman */}
      <div>
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
          Daftar penawaran
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Penawaran dibuat dari permintaan customer.
        </p>
      </div>

      {/* Kartu Metrik Ringkasan */}
      <QuotationMetricCards
        drafCount={metrics.draf}
        terkirimCount={metrics.terkirim}
        disetujuiCount={metrics.disetujui}
      />

      {/* Filter Bar (Pencarian, Tab Status & Tombol Ekspor) */}
      <QuotationFilterBar
        searchTerm={searchQuery}
        selectedStatus={statusFilter}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        onStatusChange={(val) => {
          setStatusFilter(val);
          setCurrentPage(1);
        }}
        onOpenExportPreview={() => setIsExportOpen(true)}
      />

      {/* Tabel Data Penawaran */}
      <QuotationTable
        currentData={currentData}
        filteredCount={filteredData.length}
        safeCurrentPage={safeCurrentPage}
        totalPages={totalPages}
        startIndex={startIndex}
        endIndex={endIndex}
        onPageChange={setCurrentPage}
        onRequestEdit={(item) => setQuotationToEdit(item)}
      />

      {/* Modal Ubah / Revisi Penawaran */}
      <QuotationEditModal
        quotation={quotationToEdit}
        onClose={() => setQuotationToEdit(null)}
        onSave={(updated, wasSent) => void handleSaveEdit(updated, wasSent)}
      />

      {/* Modal Ekspor PDF */}
      <ExportPdfPreviewModal
        open={isExportOpen}
        title="Pratinjau laporan PDF daftar penawaran"
        documentSubtitle="Laporan Daftar Penawaran (Quotation) — Modul Penawaran & Tagihan Penjualan"
        printedAtLabel={previewDateLabel}
        filters={[
          {
            label: "Filter Status",
            value:
              statusFilter === "APPROVED"
                ? "Disetujui"
                : statusFilter === "DRAFT"
                ? "Draf"
                : statusFilter === "SENT" || statusFilter === "PENDING_APPROVAL"
                ? "Terkirim"
                : "Semua status",
          },
          { label: "Cari", value: searchQuery.trim() ? `"${searchQuery.trim()}"` : "Semua" },
        ]}
        summaryCards={[
          { label: "Draf", value: `${metrics.draf} Draf`, accent: "navy" },
          { label: "Terkirim", value: `${metrics.terkirim} Terkirim`, accent: "navy", highlightValue: true },
          { label: "Disetujui", value: `${metrics.disetujui} Disetujui`, accent: "teal" },
        ]}
        columns={[
          { header: "Nomor" },
          { header: "Permintaan" },
          { header: "Customer" },
          { header: "Tanggal" },
          { header: "Berlaku Sampai" },
          { header: "Total", align: "right" },
          { header: "Status" },
        ]}
        rows={filteredData.map((d) => [
          d.quotation_number,
          d.permintaan_id ? `${d.permintaan_id} | ${d.permintaan_title || ""}` : "-",
          d.customer_name,
          formatTanggalIndo(d.quotation_date),
          d.valid_until ? formatTanggalIndo(d.valid_until) : "-",
          formatRupiah(d.total_amount),
          getQuotationStatusLabel(d.status),
        ])}
        totalItems={filteredData.length}
        itemLabel="Penawaran"
        onClose={() => setIsExportOpen(false)}
        onConfirmDownload={() => {
          downloadQuotationListPdf({
            quotations: filteredData,
            drafCount: metrics.draf,
            terkirimCount: metrics.terkirim,
            disetujuiCount: metrics.disetujui,
            statusFilter,
            searchQuery,
          });
          setIsExportOpen(false);
        }}
      />
    </div>
  );
}
