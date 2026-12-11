"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { CheckCircle } from "lucide-react";
import { QuotationFormHeader } from "@/components/penawaran/QuotationFormHeader";
import { QuotationValidationBanner } from "@/components/penawaran/QuotationValidationBanner";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { QuotationSaveConfirmModal } from "@/components/penawaran/QuotationSaveConfirmModal";
import { QuotationFromPermintaanCard } from "@/components/penawaran/QuotationFromPermintaanCard";
import { QuotationCustomerFields } from "@/components/penawaran/QuotationCustomerFields";
import { QuotationItemTable } from "@/components/penawaran/QuotationItemTable";
import { QuotationNotesAndTotalCard } from "@/components/penawaran/QuotationNotesAndTotalCard";
import { QuotationSummarySidebar } from "@/components/penawaran/QuotationSummarySidebar";
import { Customer } from "@/types/customer";
import { ProductItem } from "@/types/product";
import { PermintaanItem } from "@/types/permintaan";
import { syncProductsFromDatabase } from "@/lib/data/mock-products";
import { validateQuotationForm } from "@/lib/quotation-form-validation";
import { useQuotationItems } from "@/lib/use-quotation-items";
import { generateQuotationNumberForPermintaan, getTodayDateStr, calculateValidUntil } from "@/lib/data/mock-quotations";
import { loadInitialActiveServices, loadInitialQuotationCustomers } from "@/lib/quotation-workflow-helpers";
import {
  createQuotationViaApi, fetchPartnerActiveServices, filterActivePartnerServices, formatRequestDisplayCode, isUuid,
} from "@/lib/data/quotation-workflow-api";

export interface QuotationCreateFormProps {
  permintaanData: PermintaanItem;
  onSaved: (targetUrl: string) => void;
}

interface BannerState {
  message: string;
  type: "error" | "warning";
  actionHref?: string;
  actionLabel?: string;
}

export function QuotationCreateForm({ permintaanData, onSaved }: QuotationCreateFormProps) {
  const [customers] = useState<Customer[]>(loadInitialQuotationCustomers);
  const [products, setProducts] = useState<ProductItem[]>(loadInitialActiveServices);

  useEffect(() => {
    let active = true;
    fetchPartnerActiveServices().then((partnerServices) => {
      if (!active) return;
      if (partnerServices.length > 0) {
        setProducts(partnerServices);
        return;
      }
      syncProductsFromDatabase().then((dbItems) => {
        if (active && dbItems.length > 0) setProducts(filterActivePartnerServices(dbItems));
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => permintaanData.customerId || "");
  const [quotationNumber] = useState<string>(() =>
    isUuid(permintaanData.id)
      ? "PNW-YYYYMM-XXXX"
      : generateQuotationNumberForPermintaan(permintaanData.id)
  );
  const lastAutoDateRef = useRef<string>(getTodayDateStr());
  const [quotationDate, setQuotationDate] = useState<string>(() => getTodayDateStr());
  const [validUntil, setValidUntil] = useState<string>(() => calculateValidUntil(getTodayDateStr(), 14));
  const [notes, setNotes] = useState<string>("");

  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState<boolean>(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const clearError = useCallback(() => setBanner(null), []);

  const {
    items, handleAddItem, handleRemoveItem, handleProductChange, handleDescriptionChange,
    handleQuantityChange, handleUnitPriceChange, subtotal, totalAmount,
  } = useQuotationItems(permintaanData, products, clearError, 0);

  // Peringatan otomatis jika permintaan sudah pernah dibuatkan penawaran (BR-13)
  const displayRequestCode = permintaanData.displayCode || formatRequestDisplayCode(permintaanData.id);
  const isAlreadyOffered = permintaanData.status === "Sudah ditawarkan";
  const offeredWarning = useMemo<BannerState | null>(() => {
    if (!isAlreadyOffered) return null;
    const existingQuo =
      permintaanData.quotationNumber || generateQuotationNumberForPermintaan(permintaanData.id);
    const targetId = permintaanData.quotationId || existingQuo;
    return {
      message: `Permintaan ${displayRequestCode} sudah memiliki penawaran (${existingQuo}). Setiap permintaan hanya dapat memiliki satu penawaran.`,
      type: "error",
      actionHref: `/penawaran/lihat/${encodeURIComponent(targetId)}`,
      actionLabel: `Lihat penawaran ${existingQuo}`,
    };
  }, [isAlreadyOffered, permintaanData, displayRequestCode]);

  const activeBanner = banner ?? offeredWarning;

  // Sinkronisasi pergantian hari (midnight rollover) selama user belum mengubah tanggal manual
  useEffect(() => {
    const timer = setInterval(() => {
      const today = getTodayDateStr();
      if (today !== lastAutoDateRef.current) {
        const previousAutoDate = lastAutoDateRef.current;
        lastAutoDateRef.current = today;
        setQuotationDate((prev) => (prev === previousAutoDate ? today : prev));
        setValidUntil((prev) =>
          prev === calculateValidUntil(previousAutoDate, 14) ? calculateValidUntil(today, 14) : prev
        );
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const currentCustomerName = useMemo(() => {
    if (permintaanData.customerName) return permintaanData.customerName;
    return customers.find((c) => c.id === selectedCustomerId)?.name || "";
  }, [permintaanData, customers, selectedCustomerId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);

    const validation = validateQuotationForm({
      permintaanData,
      selectedCustomerId,
      items,
      catalogProducts: products,
      quotationDate,
      validUntil,
    });

    if (!validation.isValid) {
      setBanner({
        message: validation.errorMessage || "Data penawaran belum valid.",
        type: validation.bannerType,
        actionHref: validation.actionHref,
        actionLabel: validation.actionLabel,
      });
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setBanner(null);
    setIsConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const selectedCust = customers.find((c) => c.id === selectedCustomerId);
      const result = await createQuotationViaApi({
        permintaan: permintaanData,
        customerId: selectedCustomerId || permintaanData.customerId || "CUST-001",
        customerName: currentCustomerName || selectedCust?.name || "Pelanggan",
        customerPhone: permintaanData.whatsapp || selectedCust?.phone,
        customerEmail: selectedCust?.email,
        customerAddress: selectedCust?.address,
        quotationNumber,
        quotationDate,
        validUntil,
        notes,
        items,
        subtotal,
        taxRate: 0,
        taxAmount: 0,
        totalAmount,
      });

      setIsConfirmOpen(false);
      if (!result.ok) {
        setBanner({ message: result.message, type: "error" });
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      onSaved("/penawaran");
    } finally {
      setIsSubmitting(false);
    }
  };

  const backUrl = `/permintaan/lihat/${permintaanData.id}`;

  return (
    <div className="space-y-6 pb-12">
      <Breadcrumb
        items={[
          { label: "Permintaan", href: "/permintaan" },
          { label: displayRequestCode, href: backUrl },
          { label: "Buat penawaran" },
        ]}
      />
      <BackLink href={backUrl} label={`Kembali ke permintaan ${displayRequestCode}`} />

      <QuotationFormHeader
        isError={Boolean(hasAttemptedSubmit && activeBanner?.type === "error")}
        permintaanId={displayRequestCode}
      />

      <QuotationValidationBanner
        message={activeBanner?.message || null}
        type={activeBanner?.type || "error"}
        actionHref={activeBanner?.actionHref}
        actionLabel={activeBanner?.actionLabel}
        onDismiss={clearError}
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <QuotationFromPermintaanCard permintaan={permintaanData} />

            <QuotationCustomerFields
              customers={customers}
              selectedCustomerId={selectedCustomerId}
              quotationNumber={quotationNumber}
              quotationDate={quotationDate}
              validUntil={validUntil}
              hasPermintaan
              onCustomerChange={(id) => {
                setSelectedCustomerId(id);
                setBanner(null);
              }}
              onDateChange={(val) => {
                setQuotationDate(val);
                clearError();
                if (val && (!validUntil || validUntil < val)) setValidUntil(calculateValidUntil(val, 14));
              }}
              onValidUntilChange={(val) => {
                setValidUntil(val);
                clearError();
              }}
            />

            <QuotationItemTable
              items={items}
              availableProducts={products}
              hasAttemptedSubmit={hasAttemptedSubmit}
              onAddItem={handleAddItem}
              onRemoveItem={handleRemoveItem}
              onProductChange={handleProductChange}
              onDescriptionChange={handleDescriptionChange}
              onQuantityChange={handleQuantityChange}
              onUnitPriceChange={handleUnitPriceChange}
            />

            <QuotationNotesAndTotalCard
              notes={notes}
              subtotal={subtotal}
              totalAmount={totalAmount}
              onNotesChange={setNotes}
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href={backUrl}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
              >
                Batal
              </Link>
              <button
                type="submit"
                disabled={isAlreadyOffered}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white transition-colors shadow-sm ${
                  isAlreadyOffered
                    ? "bg-slate-400 cursor-not-allowed opacity-75"
                    : "bg-[#19376d] hover:bg-[#142c57] cursor-pointer"
                }`}
                suppressHydrationWarning
              >
                <CheckCircle className="w-4 h-4" />
                <span>Simpan</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-4">
            <QuotationSummarySidebar
              quotationNumber={quotationNumber}
              customerName={currentCustomerName}
              itemsCount={items.length}
              subtotal={subtotal}
              totalAmount={totalAmount}
            />
          </div>
        </div>
      </form>

      <QuotationSaveConfirmModal
        open={isConfirmOpen}
        isSubmitting={isSubmitting}
        quotationNumber={quotationNumber}
        requestCode={displayRequestCode}
        customerName={currentCustomerName}
        itemsCount={items.length}
        totalAmount={totalAmount}
        onConfirm={() => void handleConfirmSave()}
        onCancel={() => !isSubmitting && setIsConfirmOpen(false)}
      />
    </div>
  );
}
