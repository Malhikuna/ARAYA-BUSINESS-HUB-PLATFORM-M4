"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { PermintaanItem } from "@/types/permintaan";
import { Pagination } from "@/components/common/Pagination";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { PermintaanMobileCardList } from "@/components/permintaan/PermintaanMobileCardList";
import { buildWhatsAppUrl } from "@/components/permintaan/whatsapp-url";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export interface PermintaanTableProps {
  items: PermintaanItem[];
  totalFiltered: number;
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  emptyMessage?: string;
  onPageChange: (page: number) => void;
}

/**
 * Tabel Daftar Permintaan Jasa:
 * Menampilkan daftar permintaan masuk, klik baris untuk membuka detail rincian,
 * dan mendukung pagination 10 item per halaman.
 */
export function PermintaanTable({
  items,
  totalFiltered,
  currentPage,
  totalPages,
  itemsPerPage,
  emptyMessage = "Tidak ada permintaan jasa yang sesuai filter atau pencarian.",
  onPageChange,
}: PermintaanTableProps) {
  const router = useRouter();
  const startItem = totalFiltered === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalFiltered);

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
      <PermintaanMobileCardList items={items} emptyMessage={emptyMessage} />

      <ResponsiveTableScroll className="hidden md:block">
        <table className="w-full min-w-205 xl:min-w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70 whitespace-nowrap">
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5 md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]">
                Nomor
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5 min-w-36 2xl:min-w-44">
                Nama permintaan
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5">
                Customer
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5">
                Nomor WhatsApp
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5">
                Jasa diminati
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5">
                Masuk
              </th>
              <th scope="col" className="px-2.5 2xl:px-3 py-3.5">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isNew = item.status === "Baru";
                const waUrl = buildWhatsAppUrl(item.whatsapp);
                const displayCode = item.displayCode || item.id;
                const detailHref = `/permintaan/${encodeURIComponent(item.id)}`;

                return (
                  <tr
                    key={item.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Lihat detail permintaan ${displayCode}`}
                    title="Klik baris untuk melihat detail permintaan"
                    onClick={() => router.push(detailHref)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(detailHref);
                      }
                    }}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                  >
                    {/* 1. Nomor */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap font-mono font-bold text-slate-900 text-xs md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body bg-white group-hover:bg-slate-50 transition-colors">
                      {displayCode}
                    </td>

                    {/* 2. Nama Permintaan */}
                    <td className="px-2.5 2xl:px-3 py-3.5 min-w-36 max-w-44 2xl:min-w-44 2xl:max-w-52">
                      <span
                        className="font-bold text-slate-900 group-hover:text-[#19376d] transition-colors line-clamp-2 leading-snug block"
                        title={item.title}
                      >
                        {item.title}
                      </span>
                    </td>

                    {/* 3. Customer */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${
                            item.customerAvatarBg || "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {item.customerInitials || "C"}
                        </div>
                        <span
                          className="font-semibold text-slate-800 max-w-28 2xl:max-w-36 truncate block"
                          title={item.customerName}
                        >
                          {item.customerName}
                        </span>
                      </div>
                    </td>

                    {/* 4. Nomor WhatsApp */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono text-slate-700 hover:text-emerald-700 transition-colors"
                          title="Hubungi customer via WhatsApp"
                        >
                          {normalizeInitialIndonesianPhone(item.whatsapp)}
                        </a>
                      ) : (
                        <span className="font-mono text-slate-500">
                          {normalizeInitialIndonesianPhone(item.whatsapp) || "-"}
                        </span>
                      )}
                    </td>

                    {/* 5. Jasa Diminati */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap">
                      <span
                        className="inline-block max-w-34 2xl:max-w-44 truncate align-middle px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#eef4ff] text-[#19376d]"
                        title={item.serviceName}
                      >
                        {item.serviceName}
                      </span>
                    </td>

                    {/* 6. Masuk */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap">
                      <div>
                        <div className="font-medium text-slate-800">{item.date}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.time}</div>
                      </div>
                    </td>

                    {/* 7. Status */}
                    <td className="px-2.5 2xl:px-3 py-3.5 whitespace-nowrap">
                      {isNew ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#d5f0f6] text-[#0f5368] whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0e7490]" />
                          <span>Baru</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          <span>Sudah ditawarkan</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </ResponsiveTableScroll>

      {/* Pagination Footer */}
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalFiltered}
        startIndex={startItem > 0 ? startItem - 1 : 0}
        endIndex={endItem}
        itemLabel="permintaan"
        onPageChange={onPageChange}
      />
    </div>
  );
}
