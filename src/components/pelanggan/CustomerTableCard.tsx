"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  Users,
  ShieldCheck,
  UserPlus,
  Download,
  Filter,
  Building2,
  Pencil,
  Trash2,
} from "lucide-react";
import { Customer } from "@/types/customer";
import { Pagination } from "@/components/common/Pagination";
import { FilterSelect } from "@/components/common/FilterSelect";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { CustomerMobileCardList } from "@/components/pelanggan/CustomerMobileCardList";
import { useDevRole, getCustomerPartnerInfo } from "@/lib/auth/dev-role";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";

export type CustomerPartnerFilter = string;

export interface CustomerTableCardProps {
  totalCount: number;
  activeCount: number;
  recentNewCount: number;
  newThisMonthCount: number;
  searchTerm: string;
  selectedCity: string;
  availableCities?: string[];
  selectedPartnerId?: CustomerPartnerFilter;
  currentData: Customer[];
  filteredCount: number;
  safeCurrentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onSearchChange: (val: string) => void;
  onCityChange: (val: string) => void;
  onPartnerFilterChange?: (val: CustomerPartnerFilter) => void;
  onPageChange: (page: number) => void;
  onOpenExportPreview: () => void;
  onRequestDelete: (customer: Customer) => void;
}

export function CustomerTableCard({
  totalCount,
  activeCount,
  recentNewCount,
  newThisMonthCount,
  searchTerm,
  selectedCity,
  availableCities = [],
  selectedPartnerId = "Semua partner",
  currentData,
  filteredCount,
  safeCurrentPage,
  totalPages,
  startIndex,
  endIndex,
  onSearchChange,
  onCityChange,
  onPartnerFilterChange,
  onPageChange,
  onOpenExportPreview,
  onRequestDelete,
}: CustomerTableCardProps) {
  const router = useRouter();
  const { activeRole } = useDevRole();
  const showPartnerCol = activeRole === "ADMIN";
  const showSourceCol = activeRole === "PARTNER_SERVICE" || activeRole === "PARTNER_PRODUCT";
  const verifiedPartners = useVerifiedPartners();

  return (
    <>
      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3 md:gap-4 lg:gap-5 mb-5 sm:mb-6">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total pelanggan</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">{totalCount}</span>
            <span className="text-xs text-slate-400">Pelanggan terdaftar</span>
            {recentNewCount > 0 && (
              <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                +{recentNewCount} baru
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pelanggan aktif</span>
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">{activeCount}</span>
            <span className="text-xs text-slate-400">Kontak WhatsApp aktif</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs space-y-3 sm:space-y-4 @md:col-span-2 @2xl:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pelanggan baru</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">{newThisMonthCount}</span>
            <span className="text-xs text-slate-400">Bulan ini</span>
          </div>
        </div>
      </div>

      {/* Filter Bar Row */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-100 shadow-xs mb-6 flex flex-col @3xl:flex-row @3xl:items-center justify-between gap-2.5 sm:gap-3">
        <div className="relative w-full @3xl:flex-1 @3xl:max-w-96 min-w-0 text-slate-800">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={showPartnerCol ? "Cari nama pelanggan, partner, kota, telepon..." : "Cari nama pelanggan, kota, telepon, alamat..."}
            className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#f0f4fa] text-xs placeholder:text-slate-400 outline-none focus:ring-1 focus:ring-[#19376d] transition-all"
            suppressHydrationWarning
          />
          {searchTerm && (
            <button
              type="button"
              aria-label="Bersihkan pencarian pelanggan"
              onClick={() => onSearchChange("")}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              suppressHydrationWarning
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 @md:flex @md:flex-wrap @md:items-center @md:justify-end gap-2 sm:gap-2.5 w-full @3xl:w-auto shrink-0">
          {showPartnerCol && onPartnerFilterChange && (
            <FilterSelect
              ariaLabel="Filter partner pemilik"
              value={selectedPartnerId}
              onChange={onPartnerFilterChange}
              variant="soft"
              className="col-span-2 @md:col-span-1 w-full @md:w-auto"
              leadingIcon={<Building2 aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />}
              options={[
                { value: "Semua partner", label: "Semua partner" },
                ...verifiedPartners.map((partner) => ({
                  value: partner.partner_id,
                  label: `${partner.nama_usaha} (${partner.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"})`,
                })),
              ]}
            />
          )}

          <FilterSelect
            ariaLabel="Filter kota pelanggan"
            value={selectedCity}
            onChange={onCityChange}
            variant="soft"
            className="w-full @md:w-auto"
            leadingIcon={<Filter aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />}
            options={[
              "Semua kota",
              ...(availableCities && availableCities.length > 0
                ? availableCities
                : ["Bandung", "Jakarta", "Surabaya", "Semarang", "Yogyakarta"]),
            ]}
          />

          <button
            type="button"
            onClick={onOpenExportPreview}
            title="Pratinjau & ekspor daftar pelanggan ke PDF"
            className="w-full @md:w-auto inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-xl bg-[#f0f4fa] hover:bg-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
            suppressHydrationWarning
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Ekspor</span>
          </button>
        </div>
      </div>

      {/* Customer List (Card di HP < 768px, Tabel Sticky Kolom 1 di Tablet, Penuh di Desktop) */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-100 overflow-hidden">
        <CustomerMobileCardList
          customers={currentData}
          showPartnerCol={showPartnerCol}
          showSourceCol={showSourceCol}
          onRequestDelete={onRequestDelete}
        />

        <ResponsiveTableScroll className="hidden md:block">
          <table className="w-full min-w-220 xl:min-w-full table-fixed text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70">
                <th scope="col" className={`${showPartnerCol ? "w-[18%]" : showSourceCol ? "w-[19%]" : "w-[22%]"} px-4 sm:px-5 py-3.5 md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]`}>Nama Pelanggan</th>
                {showPartnerCol && <th scope="col" className="w-[15%] px-3 sm:px-4 py-3.5">Partner</th>}
                <th scope="col" className="w-[18%] px-3 sm:px-4 py-3.5">Nomor WhatsApp</th>
                <th scope="col" className={`${showPartnerCol || showSourceCol ? "w-[18%]" : "w-[22%]"} px-3 sm:px-4 py-3.5`}>Email</th>
                {showSourceCol && <th scope="col" className="w-[14%] px-3 sm:px-4 py-3.5">Sumber</th>}
                <th scope="col" className="px-3 sm:px-4 py-3.5">Alamat</th>
                <th scope="col" className="w-20 px-2 sm:px-3 py-3.5 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currentData.length > 0 ? (
                currentData.map((cust) => {
                  const pInfo = getCustomerPartnerInfo(cust);
                  const resolvedSource = cust.source || "Input partner";
                  const isM5Source =
                    resolvedSource === "Permintaan jasa" || resolvedSource === "Checkout katalog";
                  return (
                    <tr
                      key={cust.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Lihat detail pelanggan ${cust.name}`}
                      title="Klik baris untuk melihat detail pelanggan"
                      onClick={() => router.push(`/pelanggan/lihat/${cust.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/pelanggan/lihat/${cust.id}`);
                        }
                      }}
                      className={`${cust.isNew ? "bg-emerald-50/40 hover:bg-emerald-50/70" : "hover:bg-[#f5f8ff]"} focus:bg-[#f5f8ff] outline-none transition-colors cursor-pointer group`}
                    >
                      <td className={`px-4 sm:px-5 py-3.5 truncate md:sticky md:left-0 md:z-10 xl:static sticky-first-col sticky-first-col-body ${cust.isNew ? "bg-[#f2fbf7] group-hover:bg-[#e7f8f0]" : "bg-white group-hover:bg-[#f5f8ff]"} transition-colors`}>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${cust.avatarBg}`}>
                              {cust.initials}
                            </div>
                            {cust.isNew && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />}
                          </div>
                          <span className="font-bold text-slate-900 group-hover:text-[#19376d] transition-colors text-xs truncate">
                            {cust.name}
                          </span>
                          {cust.isNew && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 text-emerald-700 shrink-0">
                              Baru
                            </span>
                          )}
                        </div>
                      </td>
                      {showPartnerCol && (
                        <td className="px-3 sm:px-4 py-3.5 truncate">
                          <div className="font-semibold text-slate-800 text-xs truncate" title={pInfo.partnerName}>
                            {pInfo.partnerName}
                          </div>
                          <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium ${pInfo.partnerType === "Produk" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}>
                            {pInfo.partnerType}
                          </span>
                        </td>
                      )}
                      <td className="px-3 sm:px-4 py-3.5 font-mono tracking-tight text-slate-600 truncate" title={normalizeInitialIndonesianPhone(cust.phone) || "-"}>
                        {normalizeInitialIndonesianPhone(cust.phone) || "-"}
                      </td>
                      <td className="px-3 sm:px-4 py-3.5 text-slate-600 truncate">
                        {cust.email?.trim() && cust.email.trim() !== "-" ? (
                          cust.email.trim().toLowerCase()
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      {showSourceCol && (
                        <td className="px-3 sm:px-4 py-3.5 whitespace-nowrap">
                          <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${isM5Source ? "bg-[#c5f0ff] text-[#0c4a6e]" : "bg-[#e0e7ff] text-[#1e1b4b]"}`}>
                            {resolvedSource}
                          </span>
                        </td>
                      )}
                      <td className="px-3 sm:px-4 py-3.5 text-slate-600 truncate" title={cust.address?.trim() || "Belum diisi"}>
                        {cust.address?.trim() ? cust.address : <span className="text-slate-400 italic">Belum diisi</span>}
                      </td>
                      <td className="w-20 px-2 sm:px-3 py-3.5 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5 shrink-0">
                          <Link
                            href={`/pelanggan/ubah/${cust.id}`}
                            aria-label={`Ubah pelanggan ${cust.name}`}
                            title="Ubah pelanggan"
                            className="p-1.5 rounded-lg text-[#19376d] hover:bg-blue-50 transition-colors inline-flex items-center justify-center shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Link>
                          <span aria-hidden="true" className="text-slate-300 select-none text-xs">|</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRequestDelete(cust);
                            }}
                            aria-label={`Hapus pelanggan ${cust.name}`}
                            title="Hapus pelanggan"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors inline-flex items-center justify-center cursor-pointer shrink-0"
                            suppressHydrationWarning
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={showPartnerCol || showSourceCol ? 6 : 5} className="px-4 sm:px-6 py-12 text-center text-slate-400 text-xs">
                    Tidak ada data pelanggan yang sesuai dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTableScroll>

        <Pagination
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={filteredCount}
          startIndex={startIndex}
          endIndex={endIndex}
          itemLabel="pelanggan"
          onPageChange={onPageChange}
        />
      </div>
    </>
  );
}

