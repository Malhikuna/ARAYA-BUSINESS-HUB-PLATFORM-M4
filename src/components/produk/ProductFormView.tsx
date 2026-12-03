"use client";

import React, { useState } from "react";
import { formatRupiah } from "@/lib/format";
import { generateProductSku } from "@/lib/data/mock-products";
import { ProductCategory, ProductStatus, ProductFormErrors, BusinessMode } from "@/types/product";
import { useDevRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { ProductFormHeader } from "@/components/produk/ProductFormHeader";
import { ProductFormFields } from "@/components/produk/ProductFormFields";
import { ProductSaveConfirmModal } from "@/components/produk/ProductSaveConfirmModal";
import { ProductCatalogSidebar } from "@/components/produk/ProductCatalogSidebar";

const MAX_NAME_LENGTH = 50;
const MAX_PRICE_DIGITS = 12;
const MIN_DESCRIPTION_LENGTH = 10;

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

export interface ProductFormViewProps {
  mode: "create" | "edit";
  businessMode?: BusinessMode;
  initialValues?: ProductFormValues;
  sku?: string;
  onCancel: () => void;
  onConfirmSave: (values: ProductFormValues) => void;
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
  const { activeRole } = useDevRole();
  const isAdmin = activeRole === "ADMIN";
  const partnerTypeFilter =
    !isEdit && businessMode === "Produk"
      ? "PRODUCT"
      : !isEdit && businessMode === "Jasa"
      ? "SERVICE"
      : undefined;
  const verifiedPartners = partnerService.listVerified(partnerTypeFilter);
  const autoSelectedPartner =
    isAdmin && !isEdit && verifiedPartners.length === 1 ? verifiedPartners[0] : undefined;
  const roleDefaultPartnerId =
    activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
      ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
      : autoSelectedPartner?.partner_id || "";
  const defaultCategory =
    businessMode === "Produk" ? "Produk" : businessMode === "Jasa" ? "Jasa" : "";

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

  const validate = (): ProductFormErrors => {
    const nextErrors: ProductFormErrors = {};
    if (isAdmin && !isEdit && !form.partnerId?.trim()) {
      nextErrors.partnerId = "Pilih partner pemilik item katalog terlebih dahulu.";
    }
    if (!form.name.trim()) {
      nextErrors.name = isService
        ? "Isi nama jasa, misalnya Paket konsultasi bisnis."
        : `Isi nama ${isProduct ? "produk" : "item katalog"}.`;
    } else if (form.name.trim().length > MAX_NAME_LENGTH) {
      nextErrors.name = `Nama ${isProduct ? "produk" : isService ? "jasa" : "item katalog"} maksimal ${MAX_NAME_LENGTH} karakter.`;
    }
    if (!form.category) {
      nextErrors.category = "Pilih kategori produk atau jasa terlebih dahulu.";
    }
    if (!form.price.trim() || BigInt(form.price.trim()) <= BigInt(0)) {
      nextErrors.price = isService
        ? "Isi harga dengan angka, misalnya 1500000."
        : "Isi harga satuan acuan, misalnya 1.500.000.";
    }
    if (!form.unit?.trim()) {
      nextErrors.unit = isService
        ? "Pilih atau ketik satuan jasa, misalnya Paket, Jam, atau Sesi."
        : "Pilih atau ketik satuan barang, misalnya Unit, Pcs, atau Box.";
    }
    if (form.description.trim().length < MIN_DESCRIPTION_LENGTH) {
      nextErrors.description = `Deskripsi wajib diisi (minimal ${MIN_DESCRIPTION_LENGTH} karakter).`;
    }
    return nextErrors;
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
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, MAX_PRICE_DIGITS);
    setForm((prev) => ({ ...prev, price: digitsOnly }));
    clearFieldError("price");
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

  const pageTitle = isEdit
    ? isProduct
      ? "Ubah produk"
      : isService
      ? "Ubah jasa"
      : "Ubah item katalog"
    : isProduct
    ? "Tambah produk"
    : isService
    ? "Tambah jasa"
    : "Tambah item katalog";

  const pageSubtitle = isProduct
    ? "Masukkan rincian produk fisik baru untuk katalog penjualan dan manajemen stok."
    : isService
    ? "Masukkan rincian layanan jasa baru untuk katalog penawaran."
    : "Masukkan rincian item produk fisik atau layanan jasa baru untuk katalog.";

  const backLabel =
    businessMode === "Produk"
      ? "Kembali ke daftar produk"
      : businessMode === "Jasa"
      ? "Kembali ke daftar jasa"
      : "Kembali ke katalog";

  const breadcrumbParentLabel =
    businessMode === "Produk"
      ? "Produk"
      : businessMode === "Jasa"
      ? "Jasa"
      : "Katalog";

  const previewPrice = form.price.trim() ? formatRupiah(`${form.price.trim()}.00`) : "Rp 0";
  const displaySku =
    isEdit && sku
      ? sku
      : generateProductSku(form.name.trim() || "ITEM", (form.category as ProductCategory) || "Jasa");

  return (
    <>
      <ProductFormHeader
        isEdit={isEdit}
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle}
        hasSubmittedError={hasSubmittedError && !isAlertDismissed}
        onDismissAlert={() => setIsAlertDismissed(true)}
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
          onUnitChange={(nextUnit) => {
            setForm((prev) => ({ ...prev, unit: nextUnit }));
            clearFieldError("unit");
          }}
          onStockChange={(stockVal) => setForm((prev) => ({ ...prev, stock: stockVal }))}
          onPriceChange={handlePriceChange}
          onToggleStatus={() =>
            setForm((prev) => ({
              ...prev,
              status: prev.status === "Aktif" ? "Nonaktif" : "Aktif",
            }))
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
            (isProduct
              ? hasSubmittedError
                ? "[Nama produk belum diisi]"
                : "[Nama produk]"
              : isService
              ? hasSubmittedError
                ? "[Nama jasa belum diisi]"
                : "[Nama jasa]"
              : hasSubmittedError
              ? "[Nama item katalog belum diisi]"
              : "[Nama item katalog]")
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
          isDescriptionError={Boolean(
            hasSubmittedError && (!form.name.trim() || Boolean(errors.price))
          )}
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
        onConfirm={() => {
          setIsConfirmOpen(false);
          setIsSubmitting(true);
          onConfirmSave(form);
        }}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </>
  );
}
