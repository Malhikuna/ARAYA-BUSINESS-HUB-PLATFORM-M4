"use client";

import React, { useState } from "react";
import { getCustomerInitials, checkCustomerDuplicates } from "@/lib/data/mock-customers";
import {
  countPhoneDigits,
  formatIndonesianPhoneInput,
  normalizeInitialIndonesianPhone,
  validateIndonesianPhone,
} from "@/lib/phone-format";
import { CustomerForm, FormErrors } from "@/types/customer";
import {
  MAX_CUSTOMER_ADDRESS_LENGTH_API,
  MAX_CUSTOMER_EMAIL_LENGTH_API,
  validateCustomerName,
} from "@/lib/customer-api-error";
import { useDevRole } from "@/lib/auth/dev-role";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";
import { partnerService } from "@/lib/services/partner-directory";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { CustomerFormFields } from "@/components/pelanggan/CustomerFormFields";
import { CustomerProfileSidebar } from "@/components/pelanggan/CustomerProfileSidebar";

export interface CustomerFormViewProps {
  mode: "create" | "edit";
  initialValues?: CustomerForm;
  customerId?: string;
  fallbackName?: string;
  onConfirmSave: (form: CustomerForm) => Promise<{ error?: string; field?: keyof FormErrors } | void> | void;
}

export function CustomerFormView({
  mode,
  initialValues = { partnerId: "", name: "", phone: "", email: "", address: "" },
  customerId,
  fallbackName,
  onConfirmSave,
}: CustomerFormViewProps) {
  const isEdit = mode === "edit";
  const { activeRole, activePartnerId } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  const verifiedPartners = useVerifiedPartners();
  const defaultRolePartnerId =
    activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
      ? activePartnerId || partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
      : "";
  const normalizedInitialValues: CustomerForm = {
    ...initialValues,
    partnerId: initialValues.partnerId || defaultRolePartnerId,
    phone: normalizeInitialIndonesianPhone(initialValues.phone),
  };
  const [form, setForm] = useState<CustomerForm>(normalizedInitialValues);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [phoneHint, setPhoneHint] = useState<string | null>(null);
  const [hasSubmittedError, setHasSubmittedError] = useState(false);
  const [isAlertDismissed, setIsAlertDismissed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const validate = (): FormErrors => {
    const errs: FormErrors = {};
    if (isAdmin && !isEdit && !form.partnerId?.trim()) {
      errs.partnerId = "Pilih partner pemilik pelanggan terlebih dahulu.";
    }
    const nameError = validateCustomerName(form.name);
    if (nameError) errs.name = nameError;
    const phoneError = validateIndonesianPhone(form.phone);
    if (phoneError) errs.phone = phoneError;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedEmail = form.email.trim();
    if (trimmedEmail && !emailRegex.test(trimmedEmail)) {
      errs.email = "Format email tidak valid, contoh: nama@perusahaan.co.id.";
    } else if (trimmedEmail.length > MAX_CUSTOMER_EMAIL_LENGTH_API) {
      errs.email = `Email pelanggan maksimal ${MAX_CUSTOMER_EMAIL_LENGTH_API} karakter.`;
    }
    if (form.address.trim().length > MAX_CUSTOMER_ADDRESS_LENGTH_API) {
      errs.address = `Alamat pelanggan maksimal ${MAX_CUSTOMER_ADDRESS_LENGTH_API} karakter.`;
    }

    // Anti-duplikasi hanya berdasarkan (partner_id, phone) sesuai PRD v4.2
    if (!errs.phone) {
      const effectivePartnerId = form.partnerId?.trim() || defaultRolePartnerId;
      const dupErrors = checkCustomerDuplicates("", form.phone, customerId, effectivePartnerId);
      if (dupErrors.phone) errs.phone = dupErrors.phone;
    }

    return errs;
  };

  const clearFieldError = (field: keyof FormErrors) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        if (Object.keys(next).length === 0) setHasSubmittedError(false);
        return next;
      });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    clearFieldError(name as keyof FormErrors);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const trimmed = raw.trim();
    if (!trimmed) {
      setForm((prev) => ({ ...prev, phone: "" }));
      setPhoneHint(null);
      clearFieldError("phone");
      return;
    }
    const isFullPaste = trimmed.startsWith("+") || trimmed.startsWith("0") || trimmed.startsWith("62");
    const formatted = isFullPaste
      ? formatIndonesianPhoneInput(raw, "")
      : formatIndonesianPhoneInput(`+62 ${raw}`, form.phone);
    setForm((prev) => ({ ...prev, phone: formatted.value }));
    setPhoneHint(formatted.hint);
    clearFieldError("phone");
  };

  const handleReset = () => {
    const changedFields = (["partnerId", "name", "phone", "email", "address"] as const).filter(
      (field) => (form[field] || "") !== (normalizedInitialValues[field] || "")
    );
    setForm(normalizedInitialValues);
    setErrors({});
    setServerError(null);
    setPhoneHint(null);
    setHasSubmittedError(false);
    setIsAlertDismissed(false);
    if (typeof window !== "undefined") {
      if (changedFields.length === 1) {
        const targetEl = document.getElementById(changedFields[0]);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setServerError(null);
      setHasSubmittedError(true);
      setIsAlertDismissed(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErrors({});
    setServerError(null);
    setHasSubmittedError(false);
    setIsAlertDismissed(false);
    setIsConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setIsConfirmOpen(false);
    setIsSubmitting(true);
    try {
      const res = await onConfirmSave(form);
      if (res && res.error) {
        setErrors((prev) => ({ ...prev, [res.field || "name"]: res.error }));
        setServerError(res.error);
        setHasSubmittedError(true);
        setIsAlertDismissed(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const initials = getCustomerInitials(isEdit ? form.name || fallbackName || "Pelanggan" : form.name, isEdit ? 2 : 1);
  const formattedPhone = form.phone.trim() || "Belum diisi";
  const phoneDisplayValue = form.phone.startsWith("+62 ")
    ? form.phone.slice(4)
    : form.phone.startsWith("+62")
    ? form.phone.slice(3).trimStart()
    : form.phone;
  const phoneDigitCount = countPhoneDigits(form.phone);

  const subtitleText =
    activeRole === "PARTNER_PRODUCT"
      ? isEdit
        ? "Perbarui informasi data pelanggan untuk keperluan invoice dan pesanan."
        : "Masukkan informasi data pelanggan baru untuk keperluan invoice dan pesanan."
      : activeRole === "PARTNER_SERVICE"
      ? isEdit
        ? "Perbarui informasi data pelanggan untuk keperluan penawaran, invoice, dan pesanan."
        : "Masukkan informasi data pelanggan baru untuk keperluan penawaran, invoice, dan pesanan."
      : isEdit
      ? "Perbarui informasi data pelanggan untuk keperluan transaksi penjualan."
      : "Masukkan informasi data pelanggan baru untuk keperluan transaksi penjualan.";

  const editConfirmDescription =
    activeRole === "PARTNER_SERVICE"
      ? "Perubahan nama, kontak, email, atau alamat pelanggan ini akan langsung diterapkan pada daftar pelanggan serta dokumen penawaran berikutnya."
      : "Perubahan nama, kontak, email, atau alamat pelanggan ini akan langsung diterapkan pada daftar pelanggan dan transaksi berikutnya.";

  const errorKeys = Object.keys(errors) as Array<keyof FormErrors>;
  const isDuplicatePhoneOnly =
    errorKeys.length === 1 &&
    errorKeys[0] === "phone" &&
    Boolean(errors.phone?.toLowerCase().includes("sudah terdaftar"));
  const customerFieldLabels: Record<keyof FormErrors, string> = {
    partnerId: "Partner pemilik",
    name: "Nama pelanggan",
    phone: "Nomor WhatsApp",
    email: "Email",
    address: "Alamat lengkap",
  };
  const missingCustomerFields = errorKeys.map((key) => customerFieldLabels[key]);
  const validationDescription =
    missingCustomerFields.length > 0
      ? `Periksa dan lengkapi kolom berikut: ${missingCustomerFields.join(", ")}.`
      : undefined;

  return (
    <>
      <Breadcrumb separator="/" items={[{ label: "Pelanggan", href: "/pelanggan" }, { label: isEdit ? "Ubah" : "Tambah" }]} className="mb-3" />
      <BackLink href="/pelanggan" label="Kembali ke daftar pelanggan" />

      <div className="mb-5">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold text-slate-900 tracking-tight">
          {isEdit ? "Ubah data pelanggan" : "Tambah pelanggan"}
        </h1>
        <p className="text-xs text-slate-500 mt-1">{subtitleText}</p>
      </div>

      <FormAlertBanner
        visible={hasSubmittedError && !isAlertDismissed}
        title={
          isDuplicatePhoneOnly
            ? "Nomor WhatsApp sudah terdaftar"
            : serverError
            ? "Gagal menyimpan data"
            : undefined
        }
        description={
          isDuplicatePhoneOnly
            ? "Nomor WhatsApp tersebut sudah digunakan oleh pelanggan lain. Silakan gunakan nomor lain."
            : serverError || validationDescription
        }
        onClose={() => {
          setIsAlertDismissed(true);
          setServerError(null);
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <CustomerFormFields
          form={form}
          errors={errors}
          isEdit={isEdit}
          isAdmin={isAdmin}
          activeRole={activeRole}
          customerId={customerId}
          verifiedPartners={verifiedPartners}
          phoneDisplayValue={phoneDisplayValue}
          phoneDigitCount={phoneDigitCount}
          phoneHint={phoneHint}
          isSubmitting={isSubmitting}
          onPartnerChange={(nextPartnerId) => {
            setForm((prev) => ({ ...prev, partnerId: nextPartnerId }));
            setErrors((prev) => {
              const next = { ...prev };
              delete next.partnerId;
              if (next.phone?.toLowerCase().includes("sudah terdaftar")) delete next.phone;
              if (Object.keys(next).length === 0) setHasSubmittedError(false);
              return next;
            });
          }}
          onTextChange={handleChange}
          onPhoneChange={handlePhoneChange}
          onReset={handleReset}
          onSubmit={handleSubmit}
        />

        <CustomerProfileSidebar
          statusVariant={hasSubmittedError ? "error" : isEdit ? "active" : "draft"}
          errorBadgeLabel={isDuplicatePhoneOnly ? "Perlu diperbaiki" : "Data belum lengkap"}
          initials={initials}
          displayName={form.name.trim() || fallbackName || "Nama pelanggan"}
          phoneText={form.phone ? formattedPhone : "Belum diisi"}
          emailText={form.email.trim() || "Belum diisi"}
          addressText={form.address.trim() || "Belum ada rincian alamat"}
          isItalicPlaceholder
          customerId={isEdit ? customerId : undefined}
        />
      </div>

      <ConfirmationModal
        open={isConfirmOpen}
        title={isEdit ? "Simpan perubahan data pelanggan?" : "Simpan pelanggan baru?"}
        subtitle={isEdit ? "Konfirmasi pembaruan informasi pelanggan" : "Konfirmasi penambahan data pelanggan"}
        description={
          isEdit
            ? editConfirmDescription
            : "Pastikan informasi identitas, nomor WhatsApp, email, dan alamat pelanggan di atas sudah sesuai sebelum disimpan ke daftar pelanggan."
        }
        confirmLabel={isEdit ? "Ya, simpan perubahan" : "Ya, simpan"}
        variant={isEdit ? "primary" : "success"}
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirmOpen(false)}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#102a54] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">{initials}</div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div
              className="text-sm font-bold text-slate-900 truncate"
              title={form.name.trim()}
            >
              {form.name.trim()}
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {[isEdit ? customerId : null, formattedPhone].filter(Boolean).join(" | ")}
            </div>
            {form.email.trim() && (
              <div
                className="text-[11px] font-mono text-slate-500 truncate"
                title={form.email.trim().toLowerCase()}
              >
                {form.email.trim().toLowerCase()}
              </div>
            )}
          </div>
        </div>
        {form.address.trim() && (
          <div
            className="pt-2 border-t border-slate-200/80 text-xs text-slate-600 leading-relaxed wrap-break-word [overflow-wrap:anywhere] line-clamp-2"
            title={form.address.trim()}
          >
            {form.address.trim()}
          </div>
        )}
      </ConfirmationModal>
    </>
  );
}
