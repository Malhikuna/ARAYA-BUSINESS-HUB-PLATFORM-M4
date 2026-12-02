"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, QrCode, Search, X } from "lucide-react";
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

const ITEMS_PER_PAGE = 10;

export interface PartnerOrderTableProps {
  orders: OrderRecord[];
  filteredOrders: OrderRecord[];
  searchTerm: string;
  statusFilter: OrderFilterStatus;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: OrderFilterStatus) => void;
  onCopyTrackingCode?: (code: string) => void;
}

/**
 * Tabel daftar Order Partner (UC-08): menampilkan ringkasan progres, kode lacak,
 * dan tombol Detail seragam menuju halaman detail order untuk pembaruan status.
 */
export function PartnerOrderTable({
  orders,
  filteredOrders,
  searchTerm,
  statusFilter,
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

      {/* Toolbar Tab Status & Pencarian */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-100 shadow-xs flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#f0f4fa] rounded-xl overflow-x-auto custom-scrollbar">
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
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === tab.value
                  ? "bg-white text-[#19376d] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full @3xl:max-w-96 rounded-xl bg-[#f0f4fa] text-slate-800 focus-within:ring-1 focus-within:ring-[#19376d]">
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
            placeholder="Cari nomor order, pelanggan, invoice, kode lacak..."
            className="w-full h-10 pl-9 pr-8 bg-transparent text-xs placeholder:text-slate-400 outline-none"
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
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Tabel Order Partner */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full min-w-205 text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70 whitespace-nowrap">
                <th scope="col" className="px-4 py-3.5">Nomor Order</th>
                <th scope="col" className="px-4 py-3.5">Pelanggan &amp; Layanan</th>
                <th scope="col" className="px-4 py-3.5">Kode Lacak</th>
                <th scope="col" className="px-4 py-3.5">Invoice</th>
                <th scope="col" className="px-4 py-3.5">Status Order</th>
                <th scope="col" className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedOrders.length > 0 ? (
                paginatedOrders.map((ord) => {
                  const trackingCode = resolveTrackingCode(
                    ord.tracking_code,
                    ord.invoice_number || ord.order_number
                  );

                  return (
                    <tr
                      key={ord.id}
                      tabIndex={0}
                      role="button"
                      onClick={() => router.push(`/order/lihat/${encodeURIComponent(ord.id)}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/order/lihat/${encodeURIComponent(ord.id)}`);
                        }
                      }}
                      className="hover:bg-[#f5f8ff] focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group align-middle"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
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
                        <button
                          type="button"
                          onClick={(e) => void handleCopyCode(e, trackingCode)}
                          title="Salin kode lacak"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f0f4fa] hover:bg-[#e2edff] text-[#19376d] font-mono text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <QrCode className="w-3.5 h-3.5 text-[#0e7490] shrink-0" aria-hidden="true" />
                          <span>{trackingCode}</span>
                        </button>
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
                            : "Menunggu pelunasan"}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <OrderStatusBadge status={ord.status} compact />
                        <div className="text-[11px] text-slate-400 mt-1">
                          {formatDateTimeWib(ord.status_updated_at)}
                        </div>
                      </td>

                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => router.push(`/order/lihat/${encodeURIComponent(ord.id)}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-blue-100 text-[#19376d] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    Tidak ada data order yang sesuai dengan pencarian atau filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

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
