"use client";

import React, { useId, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { SelectDropdown } from "@/components/common/SelectDropdown";
import {
  buildPaginationRange,
  getEllipsisJumpTarget,
  parseJumpPageInput,
} from "@/lib/pagination-helpers";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  itemLabel: string;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  itemLabel,
  onPageChange,
}: PaginationProps) {
  const safeTotal = Math.max(1, Math.floor(totalPages) || 1);
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage) || 1), safeTotal);
  const jumpInputId = useId();
  const [jumpInput, setJumpInput] = useState("");

  const tokens = buildPaginationRange(safeCurrent, safeTotal);
  const showQuickEdgeButtons = safeTotal > 5;
  const showMobileEdgeButtons = safeTotal > 2;

  const goToPage = (page: number) => {
    const clamped = Math.min(Math.max(1, page), safeTotal);
    if (clamped !== safeCurrent) {
      onPageChange(clamped);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = parseJumpPageInput(jumpInput, safeTotal);
    if (target !== null) {
      goToPage(target);
    }
    setJumpInput("");
  };

  const renderJumpForm = (inputId: string, labelText: string, inputWidthClass: string) => (
    <form onSubmit={handleJumpSubmit} className="inline-flex items-center justify-center gap-1.5">
      <label htmlFor={inputId} className="text-slate-500 font-medium whitespace-nowrap">
        {labelText}
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        maxLength={4}
        value={jumpInput}
        onChange={(e) => setJumpInput(e.target.value.replace(/\D/g, ""))}
        placeholder={String(safeCurrent)}
        aria-label={`Loncat ke nomor halaman (1 sampai ${safeTotal})`}
        className={`${inputWidthClass} h-8 px-1.5 rounded-lg bg-[#f0f4fa] border border-slate-200/80 text-center text-xs font-semibold text-slate-800 tabular-nums outline-none focus:ring-1 focus:ring-[#19376d]`}
        suppressHydrationWarning
      />
      <span className="text-slate-400 tabular-nums">/ {safeTotal}</span>
      <button
        type="submit"
        disabled={!jumpInput.trim()}
        aria-label="Lompat ke halaman tujuan"
        title="Lompat ke halaman"
        className={`w-7 h-8 rounded-lg bg-[#eef4ff] text-[#19376d] flex items-center justify-center transition-colors shrink-0 ${!jumpInput.trim() ? "opacity-35 cursor-not-allowed" : "hover:bg-blue-100 cursor-pointer"}`}
        suppressHydrationWarning
      >
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </form>
  );

  const getIconBtnClass = (isDisabled: boolean) =>
    `w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 transition-colors shrink-0 ${
      isDisabled ? "opacity-35 cursor-not-allowed" : "hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
    }`;
  const getMobileIconBtnClass = (isDisabled: boolean) =>
    `w-9 h-9 rounded-xl border border-slate-200/80 bg-[#f0f4fa] flex items-center justify-center text-slate-600 transition-colors shrink-0 ${
      isDisabled ? "opacity-35 cursor-not-allowed" : "hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
    }`;

  return (
    <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 flex flex-col @3xl:flex-row items-center justify-between gap-3 text-xs">
      <div className="text-slate-500 text-center @3xl:text-left whitespace-nowrap">
        Menampilkan{" "}
        <span className="font-semibold text-slate-800">
          {totalItems === 0 ? 0 : startIndex + 1}–{endIndex}
        </span>{" "}
        dari{" "}
        <span className="font-semibold text-slate-800">{totalItems}</span>{" "}
        {itemLabel}
      </div>

      {/* Mode HP (< 640px): tombol ramah jempol + popover scroll (max 6 opsi) + lompat cepat saat > 10 halaman */}
      <div className="flex sm:hidden flex-col items-center gap-2 w-full">
        <div className="flex items-center justify-center gap-1.5 w-full">
          {showMobileEdgeButtons && (
            <button
              type="button"
              onClick={() => goToPage(1)}
              disabled={safeCurrent === 1}
              aria-label="Halaman Pertama"
              className={getMobileIconBtnClass(safeCurrent === 1)}
              suppressHydrationWarning
            >
              <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => goToPage(safeCurrent - 1)}
            disabled={safeCurrent === 1}
            aria-label="Halaman Sebelumnya"
            className={getMobileIconBtnClass(safeCurrent === 1)}
            suppressHydrationWarning
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <SelectDropdown
            ariaLabel="Pilih nomor halaman"
            title={`Halaman ${safeCurrent} dari ${safeTotal}`}
            value={String(safeCurrent)}
            disabled={safeTotal <= 1}
            maxVisibleItems={6}
            onChange={(val) => goToPage(Number(val))}
            options={Array.from({ length: safeTotal }, (_, idx) => {
              const page = idx + 1;
              return { value: String(page), label: `Hal ${page} / ${safeTotal}` };
            })}
            className="flex-1 max-w-40"
            triggerClassName={`h-9 px-3 rounded-xl bg-[#f0f4fa] border border-slate-200/80 text-xs font-semibold text-slate-800 focus:ring-1 focus:ring-[#19376d] tabular-nums ${safeTotal <= 1 ? "opacity-70 cursor-not-allowed" : "hover:bg-slate-200/70 cursor-pointer"}`}
            chevronClassName="w-3.5 h-3.5 text-slate-500"
          />

          <button
            type="button"
            onClick={() => goToPage(safeCurrent + 1)}
            disabled={safeCurrent === safeTotal}
            aria-label="Halaman Selanjutnya"
            className={getMobileIconBtnClass(safeCurrent === safeTotal)}
            suppressHydrationWarning
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {showMobileEdgeButtons && (
            <button
              type="button"
              onClick={() => goToPage(safeTotal)}
              disabled={safeCurrent === safeTotal}
              aria-label="Halaman Terakhir"
              className={getMobileIconBtnClass(safeCurrent === safeTotal)}
              suppressHydrationWarning
            >
              <ChevronsRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Input lompat halaman khusus HP saat total halaman > 10 agar tidak perlu scroll panjang */}
        {safeTotal > 10 && renderJumpForm(`${jumpInputId}-mobile`, "Lompat ke hal", "w-12")}
      </div>

      {/* Mode Tablet & Desktop (>= 640px): Smart Ellipsis + Jump-to-Page */}
      <div className="hidden sm:flex items-center flex-wrap justify-center @3xl:justify-end gap-2">
        <div className="flex items-center gap-1">
          {showQuickEdgeButtons && (
            <button
              type="button"
              onClick={() => goToPage(1)}
              disabled={safeCurrent === 1}
              aria-label="Halaman Pertama"
              title="Ke halaman pertama"
              className={getIconBtnClass(safeCurrent === 1)}
              suppressHydrationWarning
            >
              <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => goToPage(safeCurrent - 1)}
            disabled={safeCurrent === 1}
            aria-label="Halaman Sebelumnya"
            title="Halaman sebelumnya"
            className={getIconBtnClass(safeCurrent === 1)}
            suppressHydrationWarning
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          {tokens.map((token) =>
            typeof token === "number" ? (
              <button
                key={token}
                type="button"
                onClick={() => goToPage(token)}
                aria-label={`Halaman ${token}`}
                aria-current={safeCurrent === token ? "page" : undefined}
                className={`min-w-8 h-8 px-2 rounded-lg flex items-center justify-center text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  safeCurrent === token
                    ? "bg-[#19376d] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
                suppressHydrationWarning
              >
                {token}
              </button>
            ) : (
              <button
                key={token}
                type="button"
                onClick={() => goToPage(getEllipsisJumpTarget(token, safeCurrent, safeTotal))}
                aria-label={
                  token === "ellipsis-left"
                    ? "Lompat 5 halaman sebelumnya"
                    : "Lompat 5 halaman berikutnya"
                }
                title={
                  token === "ellipsis-left"
                    ? "Lompat 5 halaman ke belakang"
                    : "Lompat 5 halaman ke depan"
                }
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer select-none"
                suppressHydrationWarning
              >
                &hellip;
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => goToPage(safeCurrent + 1)}
            disabled={safeCurrent === safeTotal}
            aria-label="Halaman Selanjutnya"
            title="Halaman selanjutnya"
            className={getIconBtnClass(safeCurrent === safeTotal)}
            suppressHydrationWarning
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {showQuickEdgeButtons && (
            <button
              type="button"
              onClick={() => goToPage(safeTotal)}
              disabled={safeCurrent === safeTotal}
              aria-label="Halaman Terakhir"
              title="Ke halaman terakhir"
              className={getIconBtnClass(safeCurrent === safeTotal)}
              suppressHydrationWarning
            >
              <ChevronsRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Jump-to-Page muncul otomatis saat total halaman > 5 */}
        {showQuickEdgeButtons && (
          <>
            <span aria-hidden="true" className="h-4 w-px bg-slate-200 hidden md:inline-block" />
            {renderJumpForm(jumpInputId, "Ke", "w-11")}
          </>
        )}
      </div>
    </div>
  );
}
