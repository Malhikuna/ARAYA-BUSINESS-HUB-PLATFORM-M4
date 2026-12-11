"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode, Search, X } from "lucide-react";
import { OrderFilterStatus, OrderRecord } from "@/types/invoice-order";
import {
  formatDateId,
  formatDateTimeWib,
  normalizeOrderStatus,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";
import { OrderStatusBadge } from "@/components/order/OrderProgressStepper";
import { OrderMetricCards } from "@/components/order/OrderMetricCards";
import { Pagination } from "@/components/common/Pagination";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { PartnerOrderMobileCardList } from "@/components/order/PartnerOrderMobileCardList";

const ITEMS_PER_PAGE = 10;

export interface PartnerOrderTableProps {
  orders: OrderRecord[];
  filteredOrders: OrderRecord[];
  searchTerm: string;
  statusFilter: OrderFilterStatus;
  isProductPartner?: boolean;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: OrderFilterStatus) => void;
  onCopyTrackingCode?: (code: string) => void;
}

/**
 * Tabel daftar Order Partner (UC-08): menampilkan ringkasan progres dan kode lacak,
 * klik baris untuk membuka halaman detail order dan memperbarui status.
 */
export function PartnerOrderTable({
  orders,
  filteredOrders,
  searchTerm,
  statusFilter,
  isProductPartner = false,
  onSearchChange,
  onStatusFilterChange,
  onCopyTrackingCode,
}: PartnerOrderTableProps) {
  const router = useRouter();
  const [currentPage, setCurrentPage] = useState(1);

  const baruCount = orders.filter((o) => normalizeOrderStatus(o.status) === "baru").length;
  const diprosesCount = orders.filter((o) => normalizeOrderStatus(o.status) === "diproses").length;
  const selesaiCount = orders.filter((o) => normalizeOrderStatus(o.status) === "selesai").length;

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredOrders.length);
  const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

  const handleFilterChange = (next: OrderFilterStatus) => {
    onStatusFilterChange(next);
    setCurrentPage(1);
  };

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
      <OrderMetricCards
        baruCount={baruCount}
        diprosesCount={diprosesCount}
        selesaiCount={selesaiCount}
        activeFilter={statusFilter}
        onSelectFilter={handleFilterChange}
      />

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
            placeholder="Cari nomor order, pelanggan, invoice, kode lacak..."
            aria-label="Cari order berdasarkan nomor order, pelanggan, invoice, atau kode lacak"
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

        <div className="grid grid-cols-2 @md:inline-flex items-center gap-1 p-1 bg-[#f0f4fa] rounded-xl w-full @md:w-auto shrink-0">
          {(
            [
              { value: "ALL", label: `Semua (${orders.length})` },
              { value: "baru", label: `Baru (${baruCount})` },
              { value: "diproses", label: `Diproses (${diprosesCount})` },
              { value: "selesai", label: `Selesai (${selesaiCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => handleFilterChange(tab.value)}
              className={`px-2.5 @md:px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap text-center ${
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

      {/* Daftar Order Partner (Card vertikal di HP < 768px, Tabel Sticky Kolom 1 di Tablet, Penuh di Desktop) */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
        <PartnerOrderMobileCardList
          orders={paginatedOrders}
          onCopyTrackingCode={(e, code) => void handleCopyCode(e, code)}
        />

        <ResponsiveTableScroll className="hidden md:block">
          <table className="w-full min-w-180 xl:min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70 whitespace-nowrap">
                <th scope="col" className="px-4 py-3.5 md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]">Nomor Order</th>
                <th scope="col" className="px-4 py-3.5">
                  {isProductPartner ? "Pelanggan & Produk" : "Pelanggan & Layanan"}
                </th>
                <th scope="col" className="px-4 py-3.5">Kode Lacak</th>
                <th scope="col" className="px-4 py-3.5">Invoice</th>
                <th scope="col" className="px-4 py-3.5">Status Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedOrders.length > 0 ? (
                paginatedOrders.map((ord) => {
                  const trackingCode = resolveTrackingCode(ord.tracking_code);

                  return (
                    <tr
                      key={ord.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Lihat detail order ${ord.order_number}`}
                      title="Klik baris untuk melihat detail order"
                      onClick={() => router.push(`/order/lihat/${encodeURIComponent(ord.id)}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/order/lihat/${encodeURIComponent(ord.id)}`);
                        }
                      }}
                      className="hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group align-middle"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body bg-white group-hover:bg-[#f5f8ff] transition-colors">
                        <div className="font-mono font-bold text-[#19376d] group-hover:underline">
                          {ord.order_number}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {formatDateId(ord.created_at)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 whitespace-nowrap">
                          {ord.customer_name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-52 truncate">
                          {ord.title}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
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

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-700">
                            {ord.invoice_number}
                          </span>
                          <InvoiceStatusBadge status={ord.invoice_status} compact />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {ord.invoice_paid_at
                            ? `Dibayar: ${formatDateTimeWib(ord.invoice_paid_at)}`
                            : "Invoice telah lunas"}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <OrderStatusBadge status={ord.status} compact />
                        <div className="text-[11px] text-slate-400 mt-1">
                          {formatDateTimeWib(ord.status_updated_at)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    Tidak ada data order yang sesuai dengan pencarian atau filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTableScroll>

        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={filteredOrders.length}
          startIndex={startIndex}
          endIndex={endIndex}
          itemLabel="order"
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
