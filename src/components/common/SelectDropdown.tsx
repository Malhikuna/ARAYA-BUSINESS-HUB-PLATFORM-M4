"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface SelectDropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectDropdownProps {
  id?: string;
  name?: string;
  ariaLabel?: string;
  title?: string;
  value: string;
  options: SelectDropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  leadingIcon?: React.ReactNode;
  className?: string;
  triggerClassName?: string;
  chevronClassName?: string;
  /** Jumlah maksimum item terlihat sebelum scroll vertikal muncul (default 10). */
  maxVisibleItems?: number;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const OPTION_ROW_HEIGHT_PX = 36;
const MENU_PADDING_PX = 10;
const MENU_GAP_PX = 6;
const VIEWPORT_MARGIN_PX = 12;

/**
 * Dropdown kustom seragam, aksesibel, mendukung mode terang & gelap,
 * dirender via portal (anti terpotong tabel/modal), dan otomatis scrollable jika opsi > 10.
 */
export function SelectDropdown({
  id,
  name,
  ariaLabel,
  title,
  value,
  options,
  placeholder = "Pilih opsi...",
  disabled = false,
  onChange,
  leadingIcon,
  className = "",
  triggerClassName = "",
  chevronClassName = "",
  maxVisibleItems = 10,
}: SelectDropdownProps) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;
  const isShowingPlaceholder = !selectedOption || selectedOption.value === "";

  const computePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const maxListHeight = maxVisibleItems * OPTION_ROW_HEIGHT_PX + MENU_PADDING_PX;
    const estimatedHeight = Math.min(options.length * OPTION_ROW_HEIGHT_PX + MENU_PADDING_PX, maxListHeight);
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN_PX - MENU_GAP_PX;
    const spaceAbove = rect.top - VIEWPORT_MARGIN_PX - MENU_GAP_PX;
    const openUpward = spaceBelow < Math.min(estimatedHeight, 220) && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const clampedMaxHeight = Math.max(120, Math.min(maxListHeight, availableHeight));
    const width = Math.max(rect.width, 160);
    const preferredLeft = rect.width < width ? rect.left - (width - rect.width) / 2 : rect.left;
    const maxLeft = Math.max(VIEWPORT_MARGIN_PX, window.innerWidth - width - VIEWPORT_MARGIN_PX);
    const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, preferredLeft), maxLeft);

    setCoords(
      openUpward
        ? { bottom: window.innerHeight - rect.top + MENU_GAP_PX, left, width, maxHeight: clampedMaxHeight }
        : { top: rect.bottom + MENU_GAP_PX, left, width, maxHeight: clampedMaxHeight }
    );
  }, [maxVisibleItems, options.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    computePosition();
  }, [isOpen, computePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onReposition = () => computePosition();
    const onScroll = (event: Event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) {
        return;
      }
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) {
        setIsOpen(false);
        return;
      }
      computePosition();
    };

    document.addEventListener("pointerdown", onOutsideClick);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onOutsideClick);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [isOpen, computePosition]);

  const hasCoords = coords !== null;
  useEffect(() => {
    if (!isOpen || !hasCoords || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, hasCoords, highlightedIndex]);

  const openMenu = () => {
    if (disabled) return;
    const initialIdx = selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled);
    setHighlightedIndex(initialIdx);
    setIsOpen(true);
  };

  const selectByIndex = (idx: number) => {
    const target = options[idx];
    if (!target || target.disabled) return;
    onChange(target.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (step: 1 | -1) => {
    if (options.length === 0) return;
    let next = highlightedIndex;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + step + options.length) % options.length;
      if (!options[next]?.disabled) {
        setHighlightedIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) openMenu();
      else moveHighlight(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) openMenu();
      else moveHighlight(-1);
    } else if (e.key === "Home" && isOpen) {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightedIndex(first);
    } else if (e.key === "End" && isOpen) {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i]?.disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!isOpen) openMenu();
      else if (highlightedIndex >= 0) selectByIndex(highlightedIndex);
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      setIsOpen(false);
    } else if (e.key === "Tab" && isOpen) {
      setIsOpen(false);
    }
  };

  const menuPortal =
    isOpen && coords && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || title || placeholder}
            style={{
              position: "fixed",
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
            }}
            className="z-90 overflow-y-auto overscroll-contain custom-scrollbar rounded-xl bg-white border border-slate-200/90 shadow-lg p-1.5 animate-fade-in"
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 text-center">Tidak ada pilihan</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectByIndex(idx)}
                    className={`w-full min-h-9 px-3 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      opt.disabled
                        ? "opacity-45 cursor-not-allowed text-slate-400"
                        : isSelected
                        ? "bg-[#eef4ff] text-[#19376d] font-semibold cursor-pointer"
                        : isHighlighted
                        ? "bg-[#f5f8ff] text-slate-900 cursor-pointer"
                        : "text-slate-700 hover:bg-[#f5f8ff] cursor-pointer"
                    }`}
                    suppressHydrationWarning
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check aria-hidden="true" className="w-3.5 h-3.5 text-[#19376d] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} suppressHydrationWarning />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        title={title || selectedOption?.label || ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        suppressHydrationWarning
        className={`w-full flex items-center justify-between gap-2 text-left outline-none transition-all ${triggerClassName}`}
      >
        <span className="flex items-center gap-2.5 min-w-0 flex-1">
          {leadingIcon && <span className="shrink-0 flex items-center">{leadingIcon}</span>}
          <span
            className={`truncate ${
              isShowingPlaceholder ? "text-slate-500 font-normal" : ""
            }`}
          >
            {selectedOption?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          } ${chevronClassName || "text-slate-500"}`}
        />
      </button>
      {menuPortal}
    </div>
  );
}
