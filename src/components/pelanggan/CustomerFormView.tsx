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
import { useDevRole } from "@/lib/auth/dev-role";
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
  const { activeRole } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  const verifiedPartners = partnerService.listVerified();
  const defaultRolePartnerId =
    activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
      ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
      : "";
  const normalizedInitialValues: CustomerForm = {
    ...initialValues,
    partnerId: initialValues.partnerId || defaultRolePartnerId,
    phone: normalizeInitialIndonesianPhone(initialValues.phone),
  };
  const [form, setForm] = useState<CustomerForm>(normalizedInitialValues);
  const [errors, setErrors] = useState<FormErrors>({});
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
    if (!form.name.trim()) errs.name = "Isi nama pelanggan, misalnya PT Maju Bersama.";
    const phoneError = validateIndonesianPhone(form.phone);
    if (phoneError) errs.phone = phoneError;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedEmail = form.email.trim();
    if (trimmedEmail && !emailRegex.test(trimmedEmail)) {
      errs.email = "Format email tidak valid, contoh: nama@perusahaan.co.id.";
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
      setHasSubmittedError(true);
      setIsAlertDismissed(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErrors({});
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

  return (
    <>
      <Breadcrumb separator="/" items={[{ label: "Pelanggan", href: "/pelanggan" }, { label: isEdit ? "Ubah" : "Tambah" }]} className="mb-3" />
      <BackLink href="/pelanggan" label="Kembali ke daftar pelanggan" />

      <div className="mb-5">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold text-slate-900 tracking-tight">
          {isEdit ? "Ubah data pelanggan" : "Tambah pelanggan"}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {isEdit
            ? "Perbarui informasi data pelanggan untuk keperluan penawaran dan penagihan transaksi."
            : "Masukkan informasi data pelanggan baru untuk keperluan penawaran dan penagihan transaksi."}
        </p>
      </div>

      <FormAlertBanner
        visible={hasSubmittedError && !isAlertDismissed}
        onClose={() => setIsAlertDismissed(true)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <CustomerFormFields
          form={form}
          errors={errors}
          isEdit={isEdit}
          isAdmin={isAdmin}
          customerId={customerId}
          verifiedPartners={verifiedPartners}
          phoneDisplayValue={phoneDisplayValue}
          phoneDigitCount={phoneDigitCount}
          phoneHint={phoneHint}
          isSubmitting={isSubmitting}
          onPartnerChange={(nextPartnerId) => {
            setForm((prev) => ({ ...prev, partnerId: nextPartnerId }));
            clearFieldError("partnerId");
          }}
          onTextChange={handleChange}
          onPhoneChange={handlePhoneChange}
          onReset={handleReset}
          onSubmit={handleSubmit}
        />

        <CustomerProfileSidebar
          statusVariant={hasSubmittedError ? "error" : isEdit ? "active" : "draft"}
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
            ? "Perubahan nama, kontak, email, atau alamat pelanggan ini akan langsung diterapkan pada daftar pelanggan serta dokumen penawaran berikutnya."
            : "Pastikan informasi identitas, nomor telepon, email, dan alamat pelanggan di atas sudah sesuai sebelum disimpan ke daftar pelanggan."
        }
        confirmLabel={isEdit ? "Ya, simpan perubahan" : "Ya, simpan"}
        variant={isEdit ? "primary" : "success"}
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirmOpen(false)}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#102a54] text-white flex items-center justify-center font-bold text-xs shrink-0">{initials}</div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{form.name.trim()}</div>
            <div className="text-[11px] font-mono text-slate-500">
              {[isEdit ? customerId : null, formattedPhone, form.email.trim() || null].filter(Boolean).join(" | ")}
            </div>
          </div>
        </div>
        {form.address.trim() && (
          <div className="pt-2 border-t border-slate-200/80 text-xs text-slate-600">{form.address.trim()}</div>
        )}
      </ConfirmationModal>
    </>
  );
}
