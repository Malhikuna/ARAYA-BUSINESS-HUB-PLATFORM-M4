"use client";

import React, { useState } from "react";
import { formatRupiah } from "@/lib/format";
import { ProductCategory, ProductStatus, ProductFormErrors, BusinessMode } from "@/types/product";
import { useDevRole } from "@/lib/auth/dev-role";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";
import { partnerService } from "@/lib/services/partner-directory";
import {
  MAX_PRODUCT_PRICE_DIGITS,
  validateProductForm,
} from "@/lib/product-form-validation";
import { ProductFormHeader } from "@/components/produk/ProductFormHeader";
import { ProductFormFields } from "@/components/produk/ProductFormFields";
import { ProductSaveConfirmModal } from "@/components/produk/ProductSaveConfirmModal";
import { ProductCatalogSidebar } from "@/components/produk/ProductCatalogSidebar";

export interface ProductFormValues {
  partnerId?: string;
  name: string;
  category: "" | ProductCategory;
  status: ProductStatus;
  price: string;
  description: string;
  stock?: string;
  unit?: string;
}

export interface ProductSaveResult {
  error?: string;
  fields?: Partial<ProductFormErrors>;
}

export interface ProductFormViewProps {
  mode: "create" | "edit";
  businessMode?: BusinessMode;
  initialValues?: ProductFormValues;
  sku?: string;
  onCancel: () => void;
  onConfirmSave: (values: ProductFormValues) => Promise<ProductSaveResult | void> | ProductSaveResult | void;
}

export function ProductFormView({
  mode,
  businessMode = "Semua",
  initialValues,
  sku,
  onCancel,
  onConfirmSave,
}: ProductFormViewProps) {
  const isEdit = mode === "edit";
  const { activeRole, activePartnerId } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  // BR-02 / UC-01: Mode Admin selalu menampilkan seluruh partner terverifikasi agar tipe item mengikuti pilihan partner.
  const verifiedPartners = useVerifiedPartners();
  const autoSelectedPartner =
    isAdmin && !isEdit && verifiedPartners.length === 1 ? verifiedPartners[0] : undefined;
  const roleDefaultPartnerId =
    activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
      ? activePartnerId || partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
      : autoSelectedPartner?.partner_id || "";
  const defaultCategory =
    isAdmin && !isEdit
      ? autoSelectedPartner
        ? autoSelectedPartner.tipe_usaha === "SERVICE"
          ? "Jasa"
          : "Produk"
        : ""
      : businessMode === "Produk"
      ? "Produk"
      : businessMode === "Jasa"
      ? "Jasa"
      : "";

  const [form, setForm] = useState<ProductFormValues>(
    initialValues || {
      partnerId: roleDefaultPartnerId,
      name: "",
      category: defaultCategory,
      status: "Aktif",
      price: "",
      description: "",
      stock: businessMode === "Jasa" ? "" : "0",
      unit: "",
    }
  );

  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasSubmittedError, setHasSubmittedError] = useState(false);
  const [isAlertDismissed, setIsAlertDismissed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const isProduct = form.category === "Produk";
  const isService = form.category === "Jasa";

  const clearFieldError = (field: keyof ProductFormErrors) => {
    if (!errors[field]) return;
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      if (Object.keys(next).length === 0) setHasSubmittedError(false);
      return next;
    });
  };

  const handlePartnerChange = (partnerId: string) => {
    const picked = partnerService.findVerifiedById(partnerId);
    const derivedCat: "" | ProductCategory = picked
      ? picked.tipe_usaha === "PRODUCT"
        ? "Produk"
        : "Jasa"
      : defaultCategory;
    setForm((prev) => ({
      ...prev,
      partnerId,
      category: derivedCat,
      unit: prev.category !== derivedCat ? "" : prev.unit,
      stock: derivedCat === "Jasa" ? "" : prev.stock || "0",
    }));
    clearFieldError("partnerId");
    if (derivedCat) clearFieldError("category");
  };

  const handleCategoryChange = (newCat: "" | ProductCategory) => {
    setForm((prev) => ({
      ...prev,
      category: newCat,
      unit: prev.category !== newCat ? "" : prev.unit,
      stock: newCat === "Jasa" ? "" : prev.stock || "0",
    }));
    clearFieldError("category");
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name in errors) clearFieldError(name as keyof ProductFormErrors);
  };

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, MAX_PRODUCT_PRICE_DIGITS);
    setForm((prev) => ({ ...prev, price: digitsOnly }));
    clearFieldError("price");
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    const validationErrors = validateProductForm({
      partnerId: form.partnerId,
      name: form.name,
      category: form.category,
      price: form.price,
      description: form.description,
      unit: form.unit,
      stock: form.stock,
      isAdmin,
      isEdit,
    });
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
    if (isSubmitting) return;
    setIsConfirmOpen(false);
    setIsSubmitting(true);
    setServerError(null);
    try {
      const res = await onConfirmSave(form);
      if (res && (res.error || res.fields)) {
        if (res.fields) setErrors((prev) => ({ ...prev, ...res.fields }));
        if (res.error) setServerError(res.error);
        setHasSubmittedError(true);
        setIsAlertDismissed(false);
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const pageTitle = isEdit
    ? isProduct ? "Ubah produk" : isService ? "Ubah jasa" : "Ubah item katalog"
    : isProduct ? "Tambah produk" : isService ? "Tambah jasa" : "Tambah item katalog";

  const pageSubtitle = isProduct
    ? "Masukkan rincian produk fisik baru untuk katalog penjualan dan manajemen stok."
    : isService
    ? "Masukkan rincian layanan jasa baru untuk katalog penawaran."
    : "Masukkan rincian item produk fisik atau layanan jasa baru untuk katalog.";

  const backLabel =
    businessMode === "Produk" ? "Kembali ke daftar produk"
    : businessMode === "Jasa" ? "Kembali ke daftar jasa"
    : "Kembali ke katalog";

  const breadcrumbParentLabel =
    businessMode === "Produk" ? "Produk" : businessMode === "Jasa" ? "Jasa" : "Katalog";

  const previewPrice = form.price.trim() ? formatRupiah(`${form.price.trim()}.00`) : "Rp 0";
  const displaySku = isEdit && sku ? sku : "Otomatis dibuat sistem";
  const productFieldLabels: Record<keyof ProductFormErrors, string> = {
    partnerId: "Partner pemilik",
    name: isService ? "Nama jasa" : isProduct ? "Nama produk" : "Nama item katalog",
    category: "Kategori",
    unit: isService ? "Satuan layanan" : "Satuan",
    stock: "Stok",
    price: "Harga satuan",
    description: "Deskripsi",
  };
  const missingProductFields = (Object.keys(errors) as Array<keyof ProductFormErrors>)
    .filter((key) => Boolean(errors[key]))
    .map((key) => productFieldLabels[key]);
  const validationDescription =
    missingProductFields.length > 0
      ? `Periksa dan lengkapi kolom berikut: ${missingProductFields.join(", ")}.`
      : "Lengkapi kolom yang ditandai merah, lalu simpan lagi.";

  return (
    <>
      <ProductFormHeader
        isEdit={isEdit}
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle}
        hasSubmittedError={Boolean((hasSubmittedError || serverError) && !isAlertDismissed)}
        alertTitle={serverError ? "Gagal menyimpan data" : "Data belum lengkap"}
        alertDescription={serverError || validationDescription}
        onDismissAlert={() => {
          setIsAlertDismissed(true);
          setServerError(null);
        }}
        breadcrumbParentLabel={breadcrumbParentLabel}
        backLabel={backLabel}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <ProductFormFields
          form={form}
          errors={errors}
          businessMode={businessMode}
          isEdit={isEdit}
          isAdmin={isAdmin}
          verifiedPartners={verifiedPartners}
          isSubmitting={isSubmitting}
          onPartnerChange={handlePartnerChange}
          onCategoryChange={handleCategoryChange}
          onTextChange={handleTextChange}
          onUnitChange={(nextUnit) => { setForm((prev) => ({ ...prev, unit: nextUnit })); clearFieldError("unit"); }}
          onStockChange={(stockVal) => { setForm((prev) => ({ ...prev, stock: stockVal })); clearFieldError("stock"); }}
          onPriceChange={handlePriceChange}
          onToggleStatus={() =>
            setForm((prev) => ({ ...prev, status: prev.status === "Aktif" ? "Nonaktif" : "Aktif" }))
          }
          onCancel={onCancel}
          onSubmit={handleSubmit}
        />

        <ProductCatalogSidebar
          mode={mode}
          isProduct={isProduct}
          categoryLabel={form.category || "Katalog"}
          displayName={
            form.name.trim() ||
            (isProduct ? (hasSubmittedError ? "[Nama produk belum diisi]" : "[Nama produk]")
              : isService ? (hasSubmittedError ? "[Nama jasa belum diisi]" : "[Nama jasa]")
              : (hasSubmittedError ? "[Nama item katalog belum diisi]" : "[Nama item katalog]"))
          }
          isNameFilled={Boolean(form.name.trim())}
          descriptionText={
            hasSubmittedError && (!form.name.trim() || Boolean(errors.price))
              ? isProduct
                ? "Pratinjau belum lengkap. Lengkapi nama produk dan harga terlebih dahulu agar pratinjau katalog siap ditampilkan."
                : isService
                ? "Pratinjau belum lengkap. Lengkapi nama jasa dan harga terlebih dahulu agar pratinjau penawaran siap ditampilkan."
                : "Pratinjau belum lengkap. Lengkapi nama item dan harga terlebih dahulu agar pratinjau katalog siap ditampilkan."
              : form.description.trim() ||
                (isProduct
                  ? "Spesifikasi dan rincian produk fisik akan tampil pada invoice dan daftar pesanan."
                  : "Deskripsi lingkup jasa akan muncul di sini pada formulir penawaran dan invoice.")
          }
          isDescriptionError={Boolean(hasSubmittedError && (!form.name.trim() || Boolean(errors.price)))}
          previewPrice={previewPrice}
          unit={form.unit}
          stock={form.stock}
          hasSubmittedError={hasSubmittedError}
          hasPriceError={Boolean(errors.price)}
        />
      </div>

      <ProductSaveConfirmModal
        open={isConfirmOpen}
        isEdit={isEdit}
        form={form}
        displaySku={displaySku}
        previewPrice={previewPrice}
        onConfirm={() => void handleConfirm()}
        onCancel={() => !isSubmitting && setIsConfirmOpen(false)}
      />
    </>
  );
}
