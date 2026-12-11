"use client";

import React, { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, QrCode, Receipt, Search, X } from "lucide-react";
import { InvoiceFilterStatus, InvoiceRecord } from "@/types/invoice-order";
import { formatRupiah } from "@/lib/format";
import {
  formatDateId,
  getTodayWibIsoDate,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";
import { Pagination } from "@/components/common/Pagination";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { PartnerInvoiceMobileCardList } from "@/components/invoice/PartnerInvoiceMobileCardList";

const ITEMS_PER_PAGE = 10;
const emptySubscribe = () => () => {};
const getServerTodayIso = () => "";

export interface PartnerInvoiceTableProps {
  invoices: InvoiceRecord[];
  filteredInvoices: InvoiceRecord[];
  searchTerm: string;
  statusFilter: InvoiceFilterStatus;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: InvoiceFilterStatus) => void;
  onCopyTrackingCode?: (code: string) => void;
}

/**
 * Tabel daftar invoice untuk Partner (Partner Produk & Partner Jasa).
 */
export function PartnerInvoiceTable({
  invoices,
  filteredInvoices,
  searchTerm,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onCopyTrackingCode,
}: PartnerInvoiceTableProps) {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(1);
  const todayWib = useSyncExternalStore(emptySubscribe, getTodayWibIsoDate, getServerTodayIso);

  const unpaidCount = invoices.filter((i) => normalizeInvoiceStatus(i.status) === "UNPAID").length;
  const paidCount = invoices.filter((i) => normalizeInvoiceStatus(i.status) === "PAID").length;

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredInvoices.length);
  const paginatedInvoices = filteredInvoices.slice(startIndex, endIndex);

  const handleCopyCode = async (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      /* ignore */
    }
    onCopyTrackingCode?.(code);
  };

  return (
    <div className="space-y-5">
      {/* 3 Metrik */}
      <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3 md:gap-4 lg:gap-5">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Total invoice</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
                {invoices.length}
              </span>
              <span className="text-xs text-slate-400">dokumen</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#19376d] flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-500">Belum lunas</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
                {unpaidCount}
              </span>
              <span className="text-xs text-slate-400">menunggu pelunasan</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs flex items-center justify-between gap-3 @md:col-span-2 @2xl:col-span-1">
          <div>
            <span className="text-xs font-medium text-slate-500">Lunas</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
                {paidCount}
              </span>
              <span className="text-xs text-slate-400">terverifikasi Midtrans</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Toolbar Pencarian (Kiri/Atas) & Tab Status (Kanan/Bawah) */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-100 shadow-xs flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-3">
        <div className="relative w-full @3xl:flex-1 @3xl:max-w-96 min-w-0 rounded-xl bg-[#f0f4fa] text-slate-800 focus-within:ring-1 focus-within:ring-[#19376d]">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setCurrentPage(1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onSearchChange("");
                setCurrentPage(1);
              }
            }}
            placeholder="Cari nomor invoice, pelanggan, kode lacak..."
            aria-label="Cari invoice berdasarkan nomor, pelanggan, atau kode lacak"
            className="w-full h-10 pl-9 pr-8 bg-transparent text-xs placeholder:text-slate-400 outline-none"
            suppressHydrationWarning
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setCurrentPage(1);
              }}
              aria-label="Bersihkan pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              suppressHydrationWarning
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 @md:inline-flex items-center gap-1 p-1 bg-[#f0f4fa] rounded-xl w-full @md:w-auto shrink-0">
          {(
            [
              { value: "ALL", label: `Semua (${invoices.length})` },
              { value: "UNPAID", label: `Belum lunas (${unpaidCount})` },
              { value: "PAID", label: `Lunas (${paidCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                onStatusFilterChange(tab.value);
                setCurrentPage(1);
              }}
              className={`px-2 @md:px-3.5 py-2 rounded-lg text-[11px] @md:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap text-center ${
                statusFilter === tab.value
                  ? "bg-white text-[#19376d] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              suppressHydrationWarning
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Invoice (Card vertikal di HP < 768px, Tabel Sticky Kolom 1 di Tablet, Penuh di Desktop) */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
        <PartnerInvoiceMobileCardList
          invoices={paginatedInvoices}
          todayWib={todayWib}
          onCopyTrackingCode={(e, code) => void handleCopyCode(e, code)}
        />

        <ResponsiveTableScroll className="hidden md:block">
          <table className="w-full min-w-180 xl:min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70 whitespace-nowrap">
                <th scope="col" className="px-3 py-3.5 md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]">Nomor Invoice</th>
                <th scope="col" className="px-3 py-3.5">Pelanggan</th>
                <th scope="col" className="px-3 py-3.5">Kode Lacak</th>
                <th scope="col" className="px-3 py-3.5">Jatuh Tempo</th>
                <th scope="col" className="px-3 py-3.5 text-right">Total</th>
                <th scope="col" className="px-3 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedInvoices.length > 0 ? (
                paginatedInvoices.map((inv) => {
                  const trackingCode = resolveTrackingCode(inv.tracking_code);
                  return (
                    <tr
                      key={inv.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Lihat detail invoice ${inv.invoice_number}`}
                      title="Klik baris untuk melihat detail invoice"
                      onClick={() => router.push(`/invoice/lihat/${encodeURIComponent(inv.id)}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/invoice/lihat/${encodeURIComponent(inv.id)}`);
                        }
                      }}
                      className="hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group"
                    >
                      <td className="px-3 py-3.5 whitespace-nowrap md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body bg-white group-hover:bg-[#f5f8ff] transition-colors">
                        <div className="font-mono font-bold text-[#19376d] group-hover:underline">
                          {inv.invoice_number}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-40 lg:max-w-48 truncate">
                          {inv.title}
                        </div>
                        {inv.order_number && (
                          <div className="text-[10px] font-mono font-semibold text-[#0e7490] mt-0.5">
                            Order: {inv.order_number}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                        {inv.customer_name}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {trackingCode ? (
                          <button
                            type="button"
                            onClick={(e) => void handleCopyCode(e, trackingCode)}
                            onKeyDown={(e) => e.stopPropagation()}
                            aria-label={`Salin kode lacak ${trackingCode}`}
                            title="Salin kode lacak"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f0f4fa] hover:bg-[#e2edff] text-[#19376d] font-mono text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                            suppressHydrationWarning
                          >
                            <QrCode className="w-3.5 h-3.5 text-[#0e7490] shrink-0" aria-hidden="true" />
                            <span>{trackingCode}</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 font-mono">-</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="text-slate-600">{formatDateId(inv.due_date)}</div>
                        {isInvoiceOverdue(inv, todayWib) && (
                          <div className="text-[11px] font-semibold text-rose-600 mt-0.5">
                            Lewat jatuh tempo
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(inv.total_decimal ?? inv.total_amount)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <InvoiceStatusBadge status={inv.status} compact />
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    Tidak ada invoice yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTableScroll>

        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={filteredInvoices.length}
          startIndex={startIndex}
          endIndex={endIndex}
          itemLabel="invoice"
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
