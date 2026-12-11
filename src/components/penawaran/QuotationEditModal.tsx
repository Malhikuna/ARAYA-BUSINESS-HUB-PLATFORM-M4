"use client";

import React, { useState, useEffect } from "react";
import { X, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { Quotation, QuotationLineItem } from "@/types/quotation";
import { ProductItem } from "@/types/product";
import { formatRupiah } from "@/lib/format";
import { normalizeQuotationStatus, parsePriceRupiah } from "@/lib/data/mock-quotations";
import { fetchPartnerActiveServices } from "@/lib/data/quotation-workflow-api";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { QuotationEditItemsList } from "@/components/penawaran/QuotationEditItemsList";

export interface QuotationEditModalProps {
  quotation: Quotation | null;
  onClose: () => void;
  onSave: (updated: Quotation, wasSent: boolean) => void;
}

/**
 * Modal ubah / revisi penawaran (PRD v4.2):
 * - Boleh diubah saat status Draf maupun Terkirim (revisi saat Terkirim otomatis kembali ke Draf + sent_at dikosongkan).
 * - Penawaran Disetujui terkunci total (Read-Only).
 * - Harga satuan & jumlah item dapat disesuaikan tanpa mengubah harga katalog.
 */
export function QuotationEditModal({
  quotation,
  onClose,
  onSave,
}: QuotationEditModalProps) {
  const [quotationDate, setQuotationDate] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<QuotationLineItem[]>([]);
  const [availableServices, setAvailableServices] = useState<ProductItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<Quotation | null>(null);

  useEffect(() => {
    if (!quotation) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setQuotationDate(quotation.quotation_date);
      setValidUntil(quotation.valid_until || "");
      setNotes(quotation.notes || "");
      setItems(quotation.items.map((it) => ({ ...it })));
      setFormError(null);
      setPendingUpdate(null);
    }, 0);
    fetchPartnerActiveServices().then((list) => {
      if (active) setAvailableServices(list);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [quotation]);

  useEffect(() => {
    if (!quotation || pendingUpdate) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [quotation, pendingUpdate, onClose]);

  if (!quotation) return null;

  const canonicalStatus = normalizeQuotationStatus(quotation.status);
  const isApproved = canonicalStatus === "APPROVED";
  const isSent = canonicalStatus === "SENT";
  const canEdit = !isApproved;

  const subtotal = items.reduce((sum, it) => sum + it.subtotal, 0);
  const discountAmount = quotation.discount_amount || 0;
  const totalAmount = Math.max(0, subtotal - discountAmount);

  const handleItemPriceChange = (idx: number, raw: string) => {
    setFormError(null);
    const digits = raw.replace(/\D/g, "").slice(0, 12);
    const unitPrice = digits ? Number.parseInt(digits, 10) : 0;
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, unit_price: unitPrice, subtotal: unitPrice * it.quantity } : it
      )
    );
  };

  const handleItemQtyChange = (idx: number, raw: string) => {
    setFormError(null);
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const qty = Math.max(1, digits ? Number.parseInt(digits, 10) : 1);
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, quantity: qty, subtotal: it.unit_price * qty } : it
      )
    );
  };

  const handleAddServiceItem = (serviceId: string) => {
    const svc = availableServices.find((s) => s.id === serviceId);
    if (!svc) return;
    setFormError(null);
    const unitPrice = parsePriceRupiah(svc.price);
    setItems((prev) => [
      ...prev,
      {
        id: `NEW-${Date.now()}-${prev.length}`,
        product_service_id: svc.id,
        name: svc.name,
        description: svc.description || undefined,
        quantity: 1,
        unit_price: unitPrice,
        subtotal: unitPrice,
        unit: svc.unit || "Paket",
        category: "Jasa",
      },
    ]);
  };

  const handleRemoveServiceItem = (idx: number) => {
    setFormError(null);
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!quotationDate.trim()) {
      setFormError("Data belum lengkap. Tanggal penawaran wajib diisi.");
      return;
    }
    if (validUntil && validUntil < quotationDate) {
      setFormError("Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.");
      return;
    }
    if (items.length === 0) {
      setFormError("Data belum lengkap. Minimal 1 item layanan jasa wajib tersedia.");
      return;
    }
    if (items.some((it) => !Number.isFinite(it.unit_price) || it.unit_price <= 0)) {
      setFormError("Data belum lengkap atau tidak valid. Harga satuan setiap jasa wajib lebih dari Rp 0.");
      return;
    }
    setFormError(null);

    setPendingUpdate({
      ...quotation,
      quotation_date: quotationDate,
      valid_until: validUntil || undefined,
      status: "draf",
      sent_at: undefined,
      notes: notes.trim() || undefined,
      items,
      subtotal,
      discount_amount: discountAmount,
      tax_rate: 0,
      tax_amount: 0,
      total_amount: totalAmount,
    });
  };

  const handleConfirmSave = () => {
    if (!pendingUpdate) return;
    const updated = pendingUpdate;
    setPendingUpdate(null);
    onSave(updated, isSent);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-[1px] animate-fade-in"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-quotation-modal-title"
          className="w-full max-w-xl max-h-[86vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#19376d] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="edit-quotation-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900 font-heading truncate"
                >
                  {isSent ? "Revisi Dokumen Penawaran" : "Ubah Dokumen Penawaran"}
                </h2>
                <p className="text-[11px] text-slate-500 font-mono truncate">
                  {quotation.quotation_number} • {quotation.customer_name}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              suppressHydrationWarning
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar px-5 py-4 space-y-3.5">
              {formError && (
                <div role="alert" className="px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] leading-relaxed text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {(isApproved || isSent) && (
                <div className="px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] leading-relaxed text-amber-800 flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {isApproved
                      ? "Penawaran ini sudah disetujui dan tidak dapat diubah lagi."
                      : "Mengubah penawaran berstatus Terkirim akan mengembalikannya ke Draf secara otomatis. Setelah disimpan, unduh PDF terbaru dan kirim ulang via WhatsApp."}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-quotation-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Penawaran <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="edit-quotation-date"
                    type="date"
                    required
                    disabled={!canEdit}
                    value={quotationDate}
                    onChange={(e) => {
                      setFormError(null);
                      setQuotationDate(e.target.value);
                      if (e.target.value && (!validUntil || validUntil < e.target.value)) {
                        setValidUntil(e.target.value);
                      }
                    }}
                    className={`w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] ${
                      !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : "cursor-pointer"
                    }`}
                    suppressHydrationWarning
                  />
                </div>

                <div>
                  <label htmlFor="edit-quotation-valid-until" className="block text-xs font-semibold text-slate-700 mb-1">
                    Berlaku sampai
                  </label>
                  <input
                    id="edit-quotation-valid-until"
                    type="date"
                    disabled={!canEdit}
                    min={quotationDate || undefined}
                    value={validUntil}
                    onChange={(e) => {
                      setFormError(null);
                      setValidUntil(e.target.value);
                    }}
                    className={`w-full h-9 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] ${
                      !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : "cursor-pointer"
                    }`}
                    suppressHydrationWarning
                  />
                </div>
              </div>

              <QuotationEditItemsList
                items={items}
                availableServices={availableServices}
                totalAmount={totalAmount}
                canEdit={canEdit}
                onQuantityChange={handleItemQtyChange}
                onPriceChange={handleItemPriceChange}
                onAddItem={handleAddServiceItem}
                onRemoveItem={handleRemoveServiceItem}
              />

              <div>
                <label htmlFor="edit-quotation-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Penawaran
                </label>
                <textarea
                  id="edit-quotation-notes"
                  rows={2}
                  disabled={!canEdit}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] resize-none ${
                    !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""
                  }`}
                  placeholder="Syarat, ketentuan, atau catatan negosiasi..."
                  suppressHydrationWarning
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 h-9 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition-colors cursor-pointer"
                suppressHydrationWarning
              >
                {!canEdit ? "Tutup" : "Batal"}
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-colors cursor-pointer"
                  suppressHydrationWarning
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isSent ? "Simpan & Kembali ke Draf" : "Simpan Perubahan"}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      <ConfirmationModal
        open={Boolean(pendingUpdate)}
        title={isSent ? "Simpan revisi dan kembalikan ke Draf?" : "Simpan perubahan penawaran?"}
        subtitle="Konfirmasi pembaruan dokumen penawaran"
        description={
          isSent
            ? "Status penawaran akan kembali ke Draf dan waktu pengiriman sebelumnya dikosongkan. Unduh PDF baru dan kirim ulang via WhatsApp setelah tersimpan."
            : "Pastikan rincian harga, tanggal penawaran, masa berlaku, dan catatan sudah sesuai sebelum menyimpan perubahan."
        }
        confirmLabel={isSent ? "Ya, simpan sebagai Draf" : "Ya, simpan perubahan"}
        variant="primary"
        onConfirm={handleConfirmSave}
        onCancel={() => setPendingUpdate(null)}
      >
        {pendingUpdate && (
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Nomor penawaran</span>
              <span className="font-mono font-bold text-slate-900">{pendingUpdate.quotation_number}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Total terbaru</span>
              <span className="font-bold text-[#19376d]">{formatRupiah(pendingUpdate.total_amount)}</span>
            </div>
          </div>
        )}
      </ConfirmationModal>
    </>
  );
}
