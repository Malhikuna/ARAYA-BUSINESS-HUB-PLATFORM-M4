"use client";

import React, { useState, useEffect } from "react";
import { X, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { Quotation, QuotationLineItem } from "@/types/quotation";
import { formatRibuan, formatRupiah } from "@/lib/format";
import { normalizeQuotationStatus } from "@/lib/data/mock-quotations";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";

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
  const [pendingUpdate, setPendingUpdate] = useState<Quotation | null>(null);

  useEffect(() => {
    if (!quotation) return;
    const timer = window.setTimeout(() => {
      setQuotationDate(quotation.quotation_date);
      setValidUntil(quotation.valid_until || "");
      setNotes(quotation.notes || "");
      setItems(quotation.items.map((it) => ({ ...it })));
      setPendingUpdate(null);
    }, 0);
    return () => window.clearTimeout(timer);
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
    const digits = raw.replace(/\D/g, "").slice(0, 12);
    const unitPrice = digits ? Number.parseInt(digits, 10) : 0;
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, unit_price: unitPrice, subtotal: unitPrice * it.quantity } : it
      )
    );
  };

  const handleItemQtyChange = (idx: number, raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    const qty = Math.max(1, digits ? Number.parseInt(digits, 10) : 1);
    setItems((prev) =>
      prev.map((it, i) =>
        i === idx ? { ...it, quantity: qty, subtotal: it.unit_price * qty } : it
      )
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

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
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px] animate-fade-in"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-quotation-modal-title"
          className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#eef4ff] text-[#19376d] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="edit-quotation-modal-title"
                  className="text-base font-bold text-slate-900 font-heading"
                >
                  {isSent ? "Revisi Dokumen Penawaran" : "Ubah Dokumen Penawaran"}
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {quotation.quotation_number} • {quotation.customer_name}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {(isApproved || isSent) && (
            <div className="mx-5 sm:mx-6 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {isApproved
                  ? "Penawaran ini sudah disetujui dan terkunci total (Read-Only)."
                  : "Mengubah penawaran berstatus Terkirim akan mengembalikannya ke Draf secara otomatis. Setelah disimpan, unduh PDF terbaru dan kirim ulang via WhatsApp."}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Penawaran <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  disabled={!canEdit}
                  value={quotationDate}
                  onChange={(e) => {
                    setQuotationDate(e.target.value);
                    if (e.target.value && (!validUntil || validUntil < e.target.value)) {
                      setValidUntil(e.target.value);
                    }
                  }}
                  className={`w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] ${
                    !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : "cursor-pointer"
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Masa Berlaku
                </label>
                <input
                  type="date"
                  disabled={!canEdit}
                  min={quotationDate || undefined}
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className={`w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] ${
                    !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : "cursor-pointer"
                  }`}
                />
              </div>
            </div>

            {items.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Rincian Item & Harga Satuan</span>
                  <span className="text-[11px] text-slate-400">Harga katalog tidak ikut berubah</span>
                </div>
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {items.map((it, idx) => (
                    <div key={it.id || idx} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/40">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">{it.name}</div>
                        <div className="text-[11px] text-slate-500">Subtotal: {formatRupiah(it.subtotal)}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={!canEdit}
                          aria-label={`Jumlah ${it.name}`}
                          value={String(it.quantity)}
                          onChange={(e) => handleItemQtyChange(idx, e.target.value)}
                          className="w-16 h-9 px-2 text-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                        />
                        <div className="flex items-center h-9 rounded-lg border border-slate-200 bg-white overflow-hidden">
                          <span className="px-2 text-[11px] font-semibold text-slate-500 bg-slate-50 border-r border-slate-200 h-full flex items-center">Rp</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={!canEdit}
                            aria-label={`Harga satuan ${it.name}`}
                            value={formatRibuan(String(it.unit_price || 0))}
                            onChange={(e) => handleItemPriceChange(idx, e.target.value)}
                            className="w-28 h-full px-2 text-right text-xs font-semibold text-slate-800 outline-none disabled:bg-slate-100"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f0f4fa] text-xs">
                  <span className="font-semibold text-slate-700">Total Penawaran</span>
                  <span className="font-bold text-[#19376d] tabular-nums">{formatRupiah(totalAmount)}</span>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Penawaran
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#19376d] ${
                  !canEdit ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""
                }`}
                placeholder="Syarat, ketentuan, atau catatan negosiasi..."
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 h-10 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition-colors cursor-pointer"
              >
                {!canEdit ? "Tutup" : "Batal"}
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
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
