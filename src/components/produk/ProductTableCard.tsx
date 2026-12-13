"use client";

import React from "react";
import { Search, X, Download, Building2 } from "lucide-react";
import { ProductItem, BusinessMode } from "@/types/product";
import { Pagination } from "@/components/common/Pagination";
import { FilterSelect } from "@/components/common/FilterSelect";
import { ResponsiveTableScroll } from "@/components/common/ResponsiveTableScroll";
import { ProductMetricCards, ProductMetrics } from "@/components/produk/ProductMetricCards";
import { ProductTableRow } from "@/components/produk/ProductTableRow";
import { ProductMobileCardList } from "@/components/produk/ProductMobileCardList";
import { useDevRole } from "@/lib/auth/dev-role";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";

export type { ProductMetrics };

export interface ProductTableCardProps {
  metrics: ProductMetrics;
  businessMode: BusinessMode;
  searchTerm: string;
  selectedCategory: string;
  selectedStatus: string;
  selectedStock: string;
  selectedPrice: string;
  selectedPartnerId?: string;
  currentData: ProductItem[];
  filteredCount: number;
  safeCurrentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onBusinessModeChange: (mode: BusinessMode) => void;
  onSearchChange: (val: string) => void;
  onCategoryChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onStockChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onPartnerFilterChange?: (val: string) => void;
  onPageChange: (page: number) => void;
  onOpenExportModal: () => void;
  onRequestDelete: (item: ProductItem) => void;
}

export function ProductTableCard({
  metrics,
  businessMode,
  searchTerm,
  selectedCategory,
  selectedStatus,
  selectedStock,
  selectedPrice,
  selectedPartnerId = "Semua partner",
  currentData,
  filteredCount,
  safeCurrentPage,
  totalPages,
  startIndex,
  endIndex,
  onBusinessModeChange,
  onSearchChange,
  onCategoryChange,
  onStatusChange,
  onStockChange,
  onPriceChange,
  onPartnerFilterChange,
  onPageChange,
  onOpenExportModal,
  onRequestDelete,
}: ProductTableCardProps) {
  const { activeRole } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  const isProductOnly = businessMode === "Produk";
  const isServiceOnly = businessMode === "Jasa";
  const isServiceCategory = isServiceOnly || (businessMode === "Semua" && selectedCategory === "Jasa");
  const showSku = !isServiceOnly;
  const showUnitCol = isServiceOnly || isProductOnly;
  const hasPartnerFilter = activeRole === "ADMIN" && Boolean(onPartnerFilterChange);
  const hasActiveFilter =
    Boolean(searchTerm.trim()) ||
    (hasPartnerFilter && selectedPartnerId !== "Semua partner") ||
    (businessMode === "Semua" && selectedCategory !== "Semua kategori") ||
    (!isServiceCategory && selectedStock !== "Semua stok") ||
    selectedStatus !== "Semua status";
  const itemTypeLabel = isProductOnly ? "produk" : isServiceOnly ? "jasa" : "item katalog";
  const emptyMessage = hasActiveFilter
    ? `Tidak ada data ${itemTypeLabel} yang sesuai dengan filter pencarian.`
    : `Belum ada data ${itemTypeLabel}.`;
  const nonPartnerFilterCount =
    (businessMode === "Semua" ? 1 : 0) + (!isServiceCategory ? 1 : 0) + 2;
  const spanStatusFullWidth = nonPartnerFilterCount % 2 === 1;
  const totalTableColumns =
    5 +
    (isAdmin ? 1 : 0) +
    (!isProductOnly && !isServiceOnly ? 1 : 0) +
    (!isServiceOnly ? 1 : 0) +
    (showUnitCol ? 1 : 0);
  const verifiedPartners = useVerifiedPartners(
    businessMode === "Produk" ? "PRODUCT" : businessMode === "Jasa" ? "SERVICE" : undefined
  );

  return (
    <>
      {/* Summary Metric Cards */}
      <ProductMetricCards metrics={metrics} businessMode={businessMode} />

      {/* Filter & Action Toolbar */}
      <div className="flex flex-col gap-3.5 mb-5">
        {/* Business Mode Segmented Switcher */}
        {isAdmin && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Tampilan Katalog:</span>
              <span className="text-[11px] text-slate-500">Kelompokkan katalog seluruh partner</span>
            </div>

            <div className="grid grid-cols-3 sm:inline-flex items-center bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
              {(["Semua", "Produk", "Jasa"] as BusinessMode[]).map((mode) => {
                const isSelected = businessMode === mode;
                const label = mode === "Semua" ? "Semua Katalog" : mode === "Produk" ? "Produk (Barang)" : "Jasa (Layanan)";
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onBusinessModeChange(mode)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-white text-[#19376d] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                    suppressHydrationWarning
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Search, Filter, & Actions — Layout 2 baris seragam di semua kategori (Produk, Jasa, Semua) */}
        <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-100 shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
          {/* Kotak Pencarian */}
          <div className="relative w-full min-w-0 text-slate-800">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search aria-hidden="true" className="w-4 h-4" />
            </div>
            <input
              type="text"
              aria-label="Cari item katalog"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onSearchChange("");
              }}
              placeholder={isProductOnly ? "Cari produk barang..." : isServiceOnly ? "Cari layanan jasa..." : "Cari item katalog..."}
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#f0f4fa] text-xs placeholder:text-slate-400 outline-none focus:ring-1 focus:ring-[#19376d] transition-all"
              suppressHydrationWarning
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Bersihkan pencarian katalog"
                onClick={() => onSearchChange("")}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                suppressHydrationWarning
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Baris Dropdown Filter sejajar dengan Tombol Ekspor */}
          <div className="flex flex-col @md:flex-row @md:flex-wrap @3xl:flex-nowrap @md:items-center justify-between gap-2 sm:gap-2.5 w-full">
            <div className="grid grid-cols-2 @md:flex @md:flex-wrap @3xl:flex-nowrap @md:items-center gap-2 min-w-0">
              {hasPartnerFilter && onPartnerFilterChange && (
                <FilterSelect
                  ariaLabel="Filter partner pemilik katalog"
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

              {businessMode === "Semua" && (
                <FilterSelect
                  ariaLabel="Filter kategori item katalog"
                  value={selectedCategory}
                  onChange={onCategoryChange}
                  options={["Semua kategori", "Produk", "Jasa"]}
                  className="w-full @md:w-auto"
                  variant="soft"
                />
              )}

              {/* Dropdown Ketersediaan Stok (Produk/Semua) */}
              {!isServiceCategory && (
                <FilterSelect
                  ariaLabel="Filter ketersediaan stok produk"
                  value={selectedStock}
                  onChange={onStockChange}
                  options={["Semua stok", "Tersedia (≥ 10)", "Stok menipis (≤ 5)", "Stok habis (0)"]}
                  className="w-full @md:w-auto"
                  variant="soft"
                />
              )}

              {/* Dropdown Urutan Harga */}
              <FilterSelect
                ariaLabel="Urutan harga item katalog"
                value={selectedPrice}
                onChange={onPriceChange}
                options={[
                  "Semua harga",
                  "Harga: Tertinggi",
                  "Harga: Terendah",
                ]}
                className="w-full @md:w-auto"
                variant="soft"
              />

              {/* Dropdown Status (otomatis penuh 2 kolom saat jumlah filter non-partner ganjil agar simetris) */}
              <FilterSelect
                ariaLabel="Filter status item katalog"
                value={selectedStatus}
                onChange={onStatusChange}
                options={["Semua status", "Aktif", "Nonaktif"]}
                className={`${spanStatusFullWidth ? "col-span-2 @md:col-span-1" : ""} w-full @md:w-auto`}
                variant="soft"
              />
            </div>

            {/* Tombol Ekspor sejajar dengan dropdown */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={onOpenExportModal}
                aria-label="Ekspor data katalog ke PDF"
                title="Pratinjau & ekspor katalog ke PDF"
                className="w-full @md:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl bg-[#f0f4fa] hover:bg-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                suppressHydrationWarning
              >
                <Download aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
                <span>Ekspor</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Catalog List (Card di HP < 768px, Tabel Sticky Kolom 1 di Tablet, Penuh di Desktop) */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
        <ProductMobileCardList
          items={currentData}
          isProductOnly={isProductOnly}
          isServiceOnly={isServiceOnly}
          showPartnerCol={isAdmin}
          showSku={showSku}
          emptyMessage={emptyMessage}
          onRequestDelete={onRequestDelete}
        />

        <ResponsiveTableScroll className="hidden md:block">
          <table className={`w-full ${isAdmin ? "min-w-250" : isProductOnly ? "min-w-215" : "min-w-195"} xl:min-w-full table-fixed text-left text-xs border-collapse`}>
            <thead>
              <tr className="bg-[#eef4ff] text-slate-700 font-semibold border-b border-slate-200/70">
                <th scope="col" className={`${isAdmin ? (isServiceOnly ? "w-[20%]" : "w-[18%]") : isProductOnly ? "w-[22%]" : isServiceOnly ? "w-[24%]" : "w-[22%]"} px-3 py-3.5 md:sticky md:left-0 md:z-15 xl:static sticky-first-col bg-[#eef4ff]`}>
                  {isProductOnly ? "Nama Produk" : isServiceOnly ? "Nama Jasa" : "Nama"}
                </th>
                {isAdmin && <th scope="col" className="w-[15%] px-2.5 py-3.5">Partner</th>}
                {!isProductOnly && !isServiceOnly && <th scope="col" className="w-20 px-2.5 py-3.5">Kategori</th>}
                {!isServiceOnly && (
                  <th scope="col" className={`${isProductOnly ? "w-24" : "w-36"} px-2 py-3.5 text-center`}>
                    {isProductOnly ? "Stok" : "Stok / Satuan"}
                  </th>
                )}
                {showUnitCol && (
                  <th scope="col" className={`${isProductOnly ? "w-32" : "w-36"} px-2.5 py-3.5`}>
                    {isServiceOnly ? "Satuan Layanan" : "Satuan"}
                  </th>
                )}
                <th scope="col" className="w-28 px-3 py-3.5 text-right whitespace-nowrap">Harga</th>
                <th scope="col" className="pl-4 pr-3 py-3.5 whitespace-nowrap">Deskripsi</th>
                <th scope="col" className="w-24 px-2.5 py-3.5 whitespace-nowrap">Status</th>
                <th scope="col" className="w-20 px-2.5 py-3.5 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currentData.length > 0 ? (
                currentData.map((item) => (
                  <ProductTableRow
                    key={item.id}
                    item={item}
                    isProductOnly={isProductOnly}
                    isServiceOnly={isServiceOnly}
                    showPartnerCol={isAdmin}
                    showSku={showSku}
                    onRequestDelete={onRequestDelete}
                  />
                ))
              ) : (
                <tr>
                  <td colSpan={totalTableColumns} className="px-6 py-12 text-center text-slate-400 text-xs">
                    {emptyMessage}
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
          itemLabel="item katalog"
          onPageChange={onPageChange}
        />
      </div>
    </>
  );
}
