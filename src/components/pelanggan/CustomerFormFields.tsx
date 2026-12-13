"use client";

import React from "react";
import Link from "next/link";
import { IdCard, Phone, Mail, AlertCircle, Building2 } from "lucide-react";
import { MIN_PHONE_DIGITS, MAX_PHONE_DIGITS } from "@/lib/phone-format";
import { CustomerForm, FormErrors } from "@/types/customer";
import type { DevUserRole } from "@/lib/auth/dev-role";
import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";
import { SelectDropdown } from "@/components/common/SelectDropdown";

export const MAX_CUSTOMER_NAME_LENGTH = 150;
export const MAX_CUSTOMER_EMAIL_LENGTH = 255;
export const MAX_CUSTOMER_ADDRESS_LENGTH = 250;

export interface CustomerFormFieldsProps {
  form: CustomerForm;
  errors: FormErrors;
  isEdit: boolean;
  isAdmin: boolean;
  activeRole?: DevUserRole;
  customerId?: string;
  verifiedPartners: VerifiedPartnerRecord[];
  phoneDisplayValue: string;
  phoneDigitCount: number;
  phoneHint: string | null;
  isSubmitting: boolean;
  onPartnerChange: (partnerId: string) => void;
  onTextChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onPhoneChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onReset: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600 mt-1.5">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function TrailingErrorIcon({ show, top = false }: { show?: boolean; top?: boolean }) {
  if (!show) return null;
  return (
    <div className={top ? "absolute top-3.5 right-3.5 pointer-events-none" : "absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none"}>
      <AlertCircle className="w-4 h-4 text-red-500" />
    </div>
  );
}

/**
 * Bidang isian formulir Tambah & Ubah data pelanggan.
 */
export function CustomerFormFields({
  form,
  errors,
  isEdit,
  isAdmin,
  activeRole = "ADMIN",
  customerId,
  verifiedPartners,
  phoneDisplayValue,
  phoneDigitCount,
  phoneHint,
  isSubmitting,
  onPartnerChange,
  onTextChange,
  onPhoneChange,
  onReset,
  onSubmit,
}: CustomerFormFieldsProps) {
  return (
    <div className="lg:col-span-8 bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-100">
      <div className="bg-[#f0f4fa] rounded-xl px-4 py-3 flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
          <IdCard className="w-4 h-4 text-[#19376d]" />
          <span>Informasi identitas pelanggan</span>
        </div>
        {isEdit && <span className="text-xs text-slate-500 font-mono font-medium">ID: {customerId}</span>}
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {isAdmin && (
          <div>
            <label htmlFor="partnerId" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Partner pemilik <span className="text-red-500">*</span>
            </label>
            <SelectDropdown
              id="partnerId"
              name="partnerId"
              ariaLabel="Partner pemilik"
              disabled={isEdit}
              value={form.partnerId || ""}
              placeholder="Pilih partner pemilik terverifikasi"
              options={[
                { value: "", label: "Pilih partner pemilik terverifikasi" },
                ...verifiedPartners.map((partner) => ({
                  value: partner.partner_id,
                  label: `${partner.nama_usaha} (${partner.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa"})`,
                })),
              ]}
              onChange={onPartnerChange}
              leadingIcon={<Building2 aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />}
              triggerClassName={`h-11 px-3.5 rounded-xl text-xs text-slate-800 ${
                isEdit
                  ? "bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed"
                  : errors.partnerId
                  ? "bg-white border-2 border-red-500 ring-2 ring-red-500/10 cursor-pointer"
                  : "bg-[#f0f4fa] border border-transparent focus:ring-1 focus:ring-[#19376d] cursor-pointer"
              }`}
              chevronClassName="w-4 h-4 text-slate-400"
            />
            <FieldError message={errors.partnerId} />
            <p className="text-[11px] text-slate-400 mt-1">
              {isEdit
                ? "Partner pemilik dikunci dan tidak dapat dipindahkan setelah pelanggan tersimpan."
                : "Hanya menampilkan partner berstatus terverifikasi."}
            </p>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="name" className="block text-xs font-semibold text-slate-800">
              Nama pelanggan <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {form.name.length > 0 ? `${form.name.length}/${MAX_CUSTOMER_NAME_LENGTH} karakter` : `Maks. ${MAX_CUSTOMER_NAME_LENGTH} karakter`}
            </span>
          </div>
          <div className="relative text-slate-800">
            <input
              id="name"
              name="name"
              type="text"
              maxLength={MAX_CUSTOMER_NAME_LENGTH}
              value={form.name}
              onChange={onTextChange}
              placeholder="Contoh: PT Maju Bersama"
              className={`w-full h-11 px-4 rounded-xl text-xs placeholder:text-slate-400 outline-none transition-all ${
                errors.name
                  ? "bg-white border-2 border-red-500 pr-10 ring-2 ring-red-500/10"
                  : "bg-[#f0f4fa] border border-transparent focus:ring-1 focus:ring-[#19376d]"
              }`}
              suppressHydrationWarning
            />
            <TrailingErrorIcon show={Boolean(errors.name)} />
          </div>
          <FieldError message={errors.name} />
          <p className="text-[11px] text-slate-400 mt-1">
            Gunakan nama resmi perusahaan atau nama lengkap perorangan agar mudah dikenali saat transaksi.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="phone" className="block text-xs font-semibold text-slate-800">
              Nomor telepon / WhatsApp <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {phoneDigitCount > 0 ? `${phoneDigitCount}/${MAX_PHONE_DIGITS} digit` : `${MIN_PHONE_DIGITS}–${MAX_PHONE_DIGITS} digit`}
            </span>
          </div>
          <div
            className={`flex items-center h-11 px-4 rounded-xl transition-all relative text-slate-800 ${
              errors.phone
                ? "bg-white border-2 border-red-500 ring-2 ring-red-500/10"
                : "bg-[#f0f4fa] border border-transparent focus-within:ring-1 focus-within:ring-[#19376d]"
            }`}
          >
            <Phone aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-2" />
            <span aria-hidden="true" className="text-xs font-bold text-slate-700 select-none shrink-0 pr-2.5 mr-2.5 border-r border-slate-300/80">
              +62
            </span>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={phoneDisplayValue}
              onChange={onPhoneChange}
              placeholder="Contoh: 812 3456 7890"
              className="w-full bg-transparent border-0 outline-none pr-8 text-xs placeholder:text-slate-400"
              suppressHydrationWarning
            />
            <TrailingErrorIcon show={Boolean(errors.phone)} />
          </div>
          <FieldError message={errors.phone} />
          {!errors.phone && phoneHint && <p className="text-[11px] font-medium text-amber-600 mt-1.5">{phoneHint}</p>}
          <p className="text-[11px] text-slate-400 mt-1">
            Langsung masukkan angka setelah +62, dimulai dari angka 8 ({MIN_PHONE_DIGITS}–{MAX_PHONE_DIGITS} digit termasuk 62).
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="email" className="block text-xs font-semibold text-slate-800">
              Email <span className="text-slate-400 font-normal">(opsional)</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {form.email.length > 0 ? `${form.email.length}/${MAX_CUSTOMER_EMAIL_LENGTH} karakter` : `Maks. ${MAX_CUSTOMER_EMAIL_LENGTH} karakter`}
            </span>
          </div>
          <div
            className={`flex items-center h-11 px-4 rounded-xl transition-all relative text-slate-800 ${
              errors.email
                ? "bg-white border-2 border-red-500 ring-2 ring-red-500/10"
                : "bg-[#f0f4fa] border border-transparent focus-within:ring-1 focus-within:ring-[#19376d]"
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-3" />
            <input
              id="email"
              name="email"
              type="email"
              maxLength={MAX_CUSTOMER_EMAIL_LENGTH}
              value={form.email}
              onChange={onTextChange}
              placeholder="nama@perusahaan.co.id (opsional)"
              className="w-full bg-transparent border-0 outline-none text-xs placeholder:text-slate-400 pr-8"
              suppressHydrationWarning
            />
            <TrailingErrorIcon show={Boolean(errors.email)} />
          </div>
          <FieldError message={errors.email} />
          <p className="text-[11px] text-slate-400 mt-1">
            Opsional sebagai kontak cadangan pelanggan; dokumen transaksi tetap dikirim lewat WhatsApp.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="address" className="block text-xs font-semibold text-slate-800">
              Alamat <span className="text-slate-400 font-normal">(opsional)</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {form.address.length > 0 ? `${form.address.length}/${MAX_CUSTOMER_ADDRESS_LENGTH} karakter` : `Maks. ${MAX_CUSTOMER_ADDRESS_LENGTH} karakter`}
            </span>
          </div>
          <div className="relative text-slate-800">
            <textarea
              id="address"
              name="address"
              rows={4}
              maxLength={MAX_CUSTOMER_ADDRESS_LENGTH}
              value={form.address}
              onChange={onTextChange}
              placeholder="Tulis alamat lengkap penagihan atau pengiriman (opsional)..."
              className={`w-full p-4 rounded-xl text-xs placeholder:text-slate-400 outline-none resize-none transition-all ${
                errors.address
                  ? "bg-white border-2 border-red-500 pr-10 ring-2 ring-red-500/10"
                  : "bg-[#f0f4fa] border border-transparent focus:ring-1 focus:ring-[#19376d]"
              }`}
              suppressHydrationWarning
            />
            <TrailingErrorIcon show={Boolean(errors.address)} top />
          </div>
          <FieldError message={errors.address} />
          <p className="text-[11px] text-slate-400 mt-1">
            {activeRole === "PARTNER_PRODUCT"
              ? "Opsional saat mencatat pelanggan; alamat pengiriman wajib diisi customer saat checkout produk."
              : activeRole === "PARTNER_SERVICE"
              ? "Opsional. Alamat domisili atau lokasi pelaksanaan layanan jasa."
              : "Opsional. Alamat domisili, lokasi layanan, atau alamat pengiriman barang."}
          </p>
        </div>

        <div className="pt-4 flex items-center justify-end gap-3">
          {isEdit ? (
            <>
              <button type="button" onClick={onReset} className="px-5 h-10 rounded-xl bg-[#f0f4fa] hover:bg-slate-200/80 text-slate-700 text-xs font-semibold transition-colors" suppressHydrationWarning>
                Reset perubahan
              </button>
              <Link href="/pelanggan" className="px-5 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center transition-colors">
                Batal
              </Link>
              <button type="submit" disabled={isSubmitting} className="px-6 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50" suppressHydrationWarning>
                {isSubmitting ? "Menyimpan perubahan..." : "Simpan perubahan"}
              </button>
            </>
          ) : (
            <>
              <Link href="/pelanggan" className="px-6 h-10 rounded-xl bg-[#f0f4fa] hover:bg-slate-200/80 text-slate-700 text-xs font-semibold flex items-center justify-center transition-colors">
                Batal
              </Link>
              <button type="submit" disabled={isSubmitting} className="px-6 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold transition-all shadow-xs disabled:opacity-50" suppressHydrationWarning>
                {isSubmitting ? "Menyimpan..." : "Simpan"}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
