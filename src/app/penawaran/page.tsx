"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { ToastNotification, ToastStatus, ToastVariant } from "@/components/common/ToastNotification";
import { ExportPdfPreviewModal } from "@/components/common/ExportPdfPreviewModal";
import { QuotationMetricCards } from "@/components/penawaran/QuotationMetricCards";
import { QuotationFilterBar } from "@/components/penawaran/QuotationFilterBar";
import { QuotationTable } from "@/components/penawaran/QuotationTable";
import { formatRupiah } from "@/lib/format";
import { Quotation, QuotationFilterStatus } from "@/types/quotation";
import {
  getCachedDbQuotations,
  saveDbQuotationsCache,
  applyQuotationStorageOverlay,
  subscribeQuotationStorage,
  formatTanggalIndo,
  normalizeQuotationStatus,
  getQuotationStatusLabel,
  QUOTATION_TOAST_TYPE_KEY,
  QUOTATION_TOAST_NUMBER_KEY,
} from "@/lib/data/mock-quotations";
import {
  fetchPartnerQuotationsResultApi,
  formatRequestDisplayCode,
} from "@/lib/data/quotation-workflow-api";
import { downloadQuotationListPdf } from "@/lib/export-quotation-pdf";
import { matchesQuotationQuery } from "@/lib/search-matchers";
import { useDevRole } from "@/lib/auth/dev-role";

const ITEMS_PER_PAGE = 10;
const QUOTATION_STATUS_PRIORITY = { DRAFT: 0, SENT: 1, APPROVED: 2 } as const;

/**
 * Halaman utama Daftar Penawaran (PRD v4.2: status Draf/Terkirim/Disetujui, tanpa hapus Draf).
 */
export default function PenawaranPage() {
  const { activeRole } = useDevRole();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<QuotationFilterStatus>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [previewDateLabel, setPreviewDateLabel] = useState<string>("");
  const [toastState, setToastState] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
    variant?: ToastVariant;
  }>({
    status: "hidden",
    title: "",
    description: "",
    variant: "success",
  });

  const loadQuotations = useCallback(async () => {
    setIsSyncing(true);
    try {
      const res = await fetchPartnerQuotationsResultApi();
      if (res.ok) {
        setApiError(null);
        setQuotations(res.items);
        saveDbQuotationsCache(res.items);
      } else {
        setApiError(res.message);
      }
    } finally {
      setIsSyncing(false);
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    // 1. Muat cache DB lokal jika tersedia & tampilkan flash toast dari session storage
    const timer = window.setTimeout(() => {
      const cached = getCachedDbQuotations();
      if (cached) {
        setQuotations(applyQuotationStorageOverlay(cached));
      }
      setPreviewDateLabel(new Date().toLocaleDateString("id-ID", { dateStyle: "long" }));

      try {
        const toastType = sessionStorage.getItem(QUOTATION_TOAST_TYPE_KEY);
        const toastNum = sessionStorage.getItem(QUOTATION_TOAST_NUMBER_KEY);
        if (toastType === "created" || toastType === "draft") {
          sessionStorage.removeItem(QUOTATION_TOAST_TYPE_KEY);
          sessionStorage.removeItem(QUOTATION_TOAST_NUMBER_KEY);
          setToastState({
            status: "visible",
            title: "Penawaran tersimpan",
            description: toastNum
              ? `Penawaran ${toastNum} tersimpan sebagai draf dan siap ditinjau sebelum dikirim ke WhatsApp customer.`
              : "Penawaran tersimpan sebagai draf dan siap ditinjau sebelum dikirim ke WhatsApp customer.",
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

      void loadQuotations();
    }, 0);

    const unsubscribe = subscribeQuotationStorage(() => {
      const cached = getCachedDbQuotations();
      if (cached) {
        setQuotations(applyQuotationStorageOverlay(cached));
      }
    });

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [loadQuotations, activeRole]);

  const metrics = useMemo(() => {
    const draf = quotations.filter((q) => normalizeQuotationStatus(q.status) === "DRAFT").length;
    const terkirim = quotations.filter((q) => normalizeQuotationStatus(q.status) === "SENT").length;
    const disetujui = quotations.filter((q) => normalizeQuotationStatus(q.status) === "APPROVED").length;
    return { total: quotations.length, draf, terkirim, disetujui };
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

    // Urutan prioritas status: Draf -> Terkirim -> Disetujui, lalu dokumen baru & tanggal terbaru di tiap status
    return list.sort((a, b) => {
      const statusDiff =
        QUOTATION_STATUS_PRIORITY[normalizeQuotationStatus(a.status)] -
        QUOTATION_STATUS_PRIORITY[normalizeQuotationStatus(b.status)];
      if (statusDiff !== 0) return statusDiff;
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
        variant={toastState.variant}
        onDismiss={() => setToastState((prev) => ({ ...prev, status: "hidden" }))}
      />

      {/* Breadcrumb Navigasi */}
      <Breadcrumb items={[{ label: "Penawaran" }]} />

      {/* Header Halaman */}
      <div>
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
          Daftar penawaran
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Penawaran dikirim sebagai PDF lewat WhatsApp. Tandai disetujui setelah customer menyatakan setuju.
        </p>
      </div>

      {/* Kartu Metrik Ringkasan */}
      <QuotationMetricCards
        totalCount={metrics.total}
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

      {apiError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-rose-800 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div className="text-xs leading-relaxed min-w-0 wrap-break-word">
              <span className="font-semibold">Gagal memuat daftar penawaran:</span> {apiError}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadQuotations()}
            disabled={isSyncing}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white text-rose-700 border border-rose-200 hover:bg-rose-100/70 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            suppressHydrationWarning
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            <span>Coba lagi</span>
          </button>
        </div>
      )}

      {/* Tabel Data Penawaran */}
      <QuotationTable
        currentData={currentData}
        filteredCount={filteredData.length}
        safeCurrentPage={safeCurrentPage}
        totalPages={totalPages}
        startIndex={startIndex}
        endIndex={endIndex}
        emptyMessage={
          quotations.length === 0 && !searchQuery.trim() && statusFilter === "ALL"
            ? apiError
              ? "Data penawaran belum dapat dimuat dari server. Silakan klik Coba lagi."
              : !hasLoaded && isSyncing
              ? "Memuat daftar penawaran..."
              : "Belum ada penawaran dibuat. Buka halaman Permintaan untuk membuat penawaran baru."
            : "Tidak ada data penawaran yang sesuai dengan pencarian atau filter."
        }
        onPageChange={setCurrentPage}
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
          d.permintaan_id
            ? `${formatRequestDisplayCode(d.permintaan_id)}${d.permintaan_title ? ` | ${d.permintaan_title}` : ""}`
            : "-",
          d.customer_name,
          formatTanggalIndo(d.quotation_date),
          d.valid_until ? formatTanggalIndo(d.valid_until) : "-",
          formatRupiah(d.total_amount),
          getQuotationStatusLabel(d.status),
        ])}
        totalItems={filteredData.length}
        emptyMessage="Tidak ada data penawaran yang sesuai dengan filter pencarian."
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
