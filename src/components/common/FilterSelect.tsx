"use client";

import React from "react";
import { SelectDropdown, SelectDropdownOption } from "@/components/common/SelectDropdown";

export interface FilterSelectOption {
  value: string;
  label?: string;
}

export interface FilterSelectProps {
  id?: string;
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  options?: Array<string | FilterSelectOption>;
  leadingIcon?: React.ReactNode;
  className?: string;
  selectClassName?: string;
  variant?: "bordered" | "soft";
  title?: string;
}

/**
 * FilterSelect: Komponen dropdown filter seragam dan modular untuk toolbar pencarian.
 * Menggunakan SelectDropdown agar konsisten di Light/Dark mode dan otomatis scroll bila opsi > 10.
 */
export function FilterSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options = [],
  leadingIcon,
  className = "",
  selectClassName = "",
  variant = "bordered",
  title,
}: FilterSelectProps) {
  const normalizedOptions: SelectDropdownOption[] = options.map((opt) =>
    typeof opt === "string"
      ? { value: opt, label: opt }
      : { value: opt.value, label: opt.label ?? opt.value }
  );

  const variantClasses =
    variant === "soft"
      ? "h-10 bg-[#f0f4fa] hover:bg-slate-200/80 border border-transparent font-semibold text-slate-700"
      : "h-9.5 bg-white border border-slate-300 hover:bg-slate-50 font-medium text-slate-700";

  return (
    <SelectDropdown
      id={id}
      ariaLabel={ariaLabel}
      title={title || ariaLabel}
      value={value}
      options={normalizedOptions}
      onChange={onChange}
      leadingIcon={leadingIcon}
      className={`shrink-0 ${className}`}
      triggerClassName={`px-3 rounded-xl text-xs focus:ring-1 focus:ring-[#19376d] cursor-pointer ${variantClasses} ${selectClassName}`}
      chevronClassName="w-3.5 h-3.5 text-slate-500"
    />
  );
}
