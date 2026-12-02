"use client";

import React, { useState, useRef } from "react";
import { AlertCircle, Building2, CheckCircle2 } from "lucide-react";
import { BusinessMode, ProductItem } from "@/types/product";
import { formatRupiah } from "@/lib/format";
import { BulkImportFailedItem, ImportProductsResult, parseProductCsvContent } from "@/lib/data/mock-products";
import { useDevRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { SelectDropdown } from "@/components/common/SelectDropdown";

export interface ProductImportCsvModalProps {
  open: boolean;
  businessMode?: BusinessMode;
  onClose: () => void;
  onImportItems: (
    items: Omit<ProductItem, "id" | "createdAt">[]
  ) => Promise<ImportProductsResult>;
}

export function ProductImportCsvModal({
  open,
  businessMode = "Semua",
  onClose,
  onImportItems,
}: ProductImportCsvModalProps) {
  const { activeRole } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  const partnerTypeFilter =
    businessMode === "Produk" ? "PRODUCT" : businessMode === "Jasa" ? "SERVICE" : undefined;
  const verifiedPartners = partnerService.listVerified(partnerTypeFilter);
  const defaultAdminPartner = verifiedPartners.length === 1 ? verifiedPartners[0].partner_id : "";

  const [selectedPartnerId, setSelectedPartnerId] = useState(defaultAdminPartner);
  const [importedFileName, setImportedFileName] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{
    insertedCount: number;
    failed: BulkImportFailedItem[];
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [parsedImportItems, setParsedImportItems] = useState<Omit<ProductItem, "id" | "createdAt">[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPartner = partnerService.findVerifiedById(selectedPartnerId);
  const effectiveMode: BusinessMode =
    isAdmin && selectedPartner
      ? selectedPartner.tipe_usaha === "PRODUCT"
        ? "Produk"
        : "Jasa"
      : businessMode;

  const isServiceOnly = effectiveMode === "Jasa";
  const isProductOnly = effectiveMode === "Produk";

  const modalTitle = isServiceOnly
    ? "Impor data layanan jasa"
    : isProductOnly
    ? "Impor data produk"
    : "Impor data katalog";

  const modalSubtitle = isServiceOnly
    ? "Unggah berkas CSV katalog layanan jasa"
    : isProductOnly
    ? "Unggah berkas CSV katalog produk fisik"
    : "Unggah berkas CSV katalog produk dan jasa";

  const modalDescription = isServiceOnly
    ? "Pastikan format berkas berekstensi .csv dengan susunan kolom: Nama Jasa, Harga, Deskripsi, Satuan (opsional). Seluruh baris otomatis tersimpan sebagai Jasa tanpa kolom Stok atau SKU."
    : isProductOnly
    ? "Pastikan format berkas berekstensi .csv dengan susunan kolom: Nama Produk, Harga, Deskripsi, Stok (opsional), Satuan (opsional). Seluruh baris otomatis tersimpan sebagai Produk."
    : "Pastikan format berkas berekstensi .csv dengan susunan kolom: Nama, Kategori (Produk/Jasa), Harga, Deskripsi, Stok (opsional), Satuan (opsional).";

  const resetModalState = () => {
    setSelectedPartnerId(defaultAdminPartner);
    setImportedFileName("");
    setImportError(null);
    setImportSummary(null);
    setParsedImportItems([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (isImporting) return;
    resetModalState();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isAdmin && !selectedPartner) {
      setImportError("Pilih partner pemilik terverifikasi terlebih dahulu sebelum mengunggah CSV.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const file = e.target.files?.[0];
    if (!file) {
      setImportedFileName("");
      setParsedImportItems([]);
      setImportError("Silakan pilih berkas CSV terlebih dahulu.");
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setImportedFileName(file.name);
      setParsedImportItems([]);
      setImportError("Format berkas tidak didukung. Harap unggah berkas dengan format .csv.");
      return;
    }

    setImportedFileName(file.name);
    setImportError(null);
    setImportSummary(null);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === "string" ? reader.result : "";
        const { items, error } = parseProductCsvContent(text, effectiveMode);
        const targetPartnerId =
          isAdmin && selectedPartner
            ? selectedPartner.partner_id
            : activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
            ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
            : undefined;
        setParsedImportItems(
          targetPartnerId ? items.map((item) => ({ ...item, partnerId: targetPartnerId })) : items
        );
        setImportError(error);
      } catch {
        setImportError("Gagal membaca berkas CSV. Periksa kembali struktur data berkas.");
        setParsedImportItems([]);
      }
    };
    reader.onerror = () => {
      setImportError("Terjadi kesalahan saat membaca berkas CSV.");
      setParsedImportItems([]);
    };
    reader.readAsText(file);
  };

  const isPartialReportDone = Boolean(importSummary && importSummary.insertedCount > 0);

  const handleConfirm = async () => {
    if (isImporting) return;
    if (isPartialReportDone) {
      handleClose();
      return;
    }
    if (isAdmin && !selectedPartner) {
      setImportError("Pilih partner pemilik terverifikasi terlebih dahulu sebelum mengimpor data.");
      return;
    }
    if (!importedFileName) {
      setImportError("Silakan pilih berkas CSV terlebih dahulu sebelum mengimpor data.");
      return;
    }
    if (!importedFileName.toLowerCase().endsWith(".csv")) {
      setImportError("Format berkas tidak didukung. Harap unggah berkas dengan format .csv.");
      return;
    }
    if (parsedImportItems.length === 0) {
      setImportError("Berkas CSV tidak memiliki baris data katalog yang dapat diimpor.");
      return;
    }

    setIsImporting(true);
    setImportError(null);
    setImportSummary(null);
    try {
      const result = await onImportItems(parsedImportItems);
      const failedRows = result.failed ?? [];
      if (!result.ok) {
        setImportError(result.error || "Gagal menyimpan data impor katalog ke server.");
        if (failedRows.length > 0) {
          setImportSummary({ insertedCount: 0, failed: failedRows });
        }
        return;
      }
      if (failedRows.length > 0) {
        setImportSummary({ insertedCount: result.insertedCount, failed: failedRows });
        setParsedImportItems([]);
        setImportedFileName("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      resetModalState();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <ConfirmationModal
      open={open}
      title={modalTitle}
      subtitle={modalSubtitle}
      description={modalDescription}
      confirmLabel={isImporting ? "Mengimpor..." : isPartialReportDone ? "Selesai" : "Impor ke katalog"}
      confirmDisabled={isImporting}
      variant="primary"
      onConfirm={() => void handleConfirm()}
      onCancel={handleClose}
    >
      <div className="space-y-3">
        {importError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs animate-fade-in"
          >
            <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-bold block text-rose-800">Gagal memproses impor</span>
              <span className="text-[11px] leading-relaxed text-rose-700">{importError}</span>
            </div>
          </div>
        )}

        {importSummary && importSummary.failed.length > 0 && (
          <div
            role="status"
            className={`p-3 rounded-xl border text-xs space-y-2 animate-fade-in ${
              importSummary.insertedCount > 0
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-rose-50/70 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {importSummary.insertedCount > 0 ? (
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>
                {importSummary.insertedCount > 0
                  ? `Impor parsial: ${importSummary.insertedCount} item tersimpan, ${importSummary.failed.length} baris dilewati.`
                  : `Rincian ${importSummary.failed.length} baris ditolak:`}
              </span>
            </div>
            <ul className="max-h-28 overflow-y-auto custom-scrollbar space-y-1 text-[11px] pr-1">
              {importSummary.failed.map((row) => (
                <li key={`${row.row}-${row.sku || row.name || "err"}`} className="leading-snug">
                  <span className="font-semibold">Baris #{row.row}</span>
                  {row.name ? ` (${row.name})` : ""}: {row.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {isAdmin && (
          <div>
            <label htmlFor="csv-import-partner" className="block text-[11px] font-bold text-slate-700 mb-1.5">
              Partner pemilik <span className="text-rose-500">*</span>
            </label>
            <SelectDropdown
              id="csv-import-partner"
              ariaLabel="Partner pemilik"
              value={selectedPartnerId}
              disabled={isImporting}
              placeholder="Pilih partner pemilik terverifikasi"
              options={[
                { value: "", label: "Pilih partner pemilik terverifikasi" },
                ...verifiedPartners.map((partner) => ({
                  value: partner.partner_id,
                  label: `${partner.nama_usaha} (${partner.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"})`,
                })),
              ]}
              onChange={(nextPartnerId) => {
                setSelectedPartnerId(nextPartnerId);
                setImportedFileName("");
                setParsedImportItems([]);
                setImportError(null);
                setImportSummary(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              leadingIcon={<Building2 aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />}
              triggerClassName="h-10 px-3 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs focus:ring-1 focus:ring-[#19376d] cursor-pointer"
              chevronClassName="w-3.5 h-3.5 text-slate-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Seluruh item dari berkas CSV akan dikaitkan ke partner terpilih.
            </p>
          </div>
        )}

        <div>
          <label htmlFor="csv-import-input" className="block text-[11px] font-bold text-slate-700 mb-1.5">
            Pilih berkas CSV <span className="text-rose-500">*</span>
          </label>
          <input
            ref={fileInputRef}
            id="csv-import-input"
            type="file"
            accept=".csv,text/csv"
            disabled={isImporting}
            onChange={handleFileChange}
            className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#e6eef8] file:text-[#19376d] hover:file:bg-[#d8e5f5] cursor-pointer disabled:opacity-60"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            {importedFileName
              ? `Berkas dipilih: ${importedFileName} (${parsedImportItems.length} baris data ditemukan)`
              : "Hanya menerima berkas berformat .csv dengan pemisah koma (,) atau titik koma (;)."}
          </p>
        </div>

        {parsedImportItems.length > 0 && (
          <div className="pt-2.5 border-t border-slate-200/80 space-y-2 max-h-36 overflow-y-auto custom-scrollbar">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
              Pratinjau {parsedImportItems.length} item siap impor:
            </span>
            {parsedImportItems.map((item, idx) => (
              <div key={`${item.sku}-${idx}`} className="flex items-start justify-between gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-200/80">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{item.name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {item.category === "Produk" ? `${item.sku} | ` : ""}{item.category} | {item.status}
                    {item.category === "Produk" ? ` | Stok: ${item.stock ?? 0} ${item.unit || "Unit"}` : ` | Per ${item.unit || "Paket"}`}
                  </div>
                </div>
                <div className="font-bold text-[#19376d] shrink-0">{formatRupiah(item.price)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ConfirmationModal>
  );
}
