"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ModuleComingSoonView } from "@/components/common/ModuleComingSoonView";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { PartnerInvoiceTable } from "@/components/invoice/PartnerInvoiceTable";
import { InvoiceFilterStatus, InvoiceRecord } from "@/types/invoice-order";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import { normalizeInvoiceStatus, resolveTrackingCode } from "@/lib/invoice-order-helpers";
import { fetchPartnerInvoicesResultApi } from "@/lib/data/invoice-order-api";
import { subscribeInvoiceOrderStore } from "@/lib/data/mock-invoices-orders";

function InvoicePageContent() {
  const searchParams = useSearchParams();
  const quotationIdFilter = searchParams.get("quotation_id")?.trim() || "";
  const { activeRole } = useDevRole();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<InvoiceFilterStatus>("ALL");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({ status: "hidden", title: "", description: "" });

  const loadInvoices = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetchPartnerInvoicesResultApi();
      setInvoices(res.items);
      setLoadError(res.ok ? null : res.message);
      setIsLoaded(true);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPartnerInvoicesResultApi().then((res) => {
        if (!active) return;
        setInvoices(res.items);
        setLoadError(res.ok ? null : res.message);
        setIsLoaded(true);
      });
    };
    load();
    const unsub = subscribeInvoiceOrderStore(load);
    return () => {
      active = false;
      unsub();
    };
  }, [activeRole]);

  const filteredInvoices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qFilter = quotationIdFilter.toLowerCase();
    return invoices.filter((inv) => {
      const canonical = normalizeInvoiceStatus(inv.status);
      const matchStatus = statusFilter === "ALL" || canonical === statusFilter;
      const matchQuotation =
        !qFilter ||
        inv.quotation_id?.toLowerCase() === qFilter ||
        inv.quotation_number?.toLowerCase() === qFilter;
      const trackingCode = resolveTrackingCode(inv.tracking_code);
      const matchQuery =
        !q ||
        `${inv.invoice_number} ${trackingCode} ${inv.title} ${inv.partner_name} ${inv.customer_name} ${inv.order_number || ""}`
          .toLowerCase()
          .includes(q);
      return matchStatus && matchQuotation && matchQuery;
    });
  }, [invoices, searchTerm, statusFilter, quotationIdFilter]);

  return (
    <div className="space-y-6 pb-12">
      <ToastNotification
        status={toast.status}
        title={toast.title}
        description={toast.description}
        onDismiss={() => setToast((prev) => ({ ...prev, status: "hidden" }))}
      />

      <Breadcrumb items={[{ label: "Invoice" }]} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold tracking-tight text-slate-900">
            Daftar invoice
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Pantau status tagihan invoice, kode lacak pelanggan, dan pelunasan otomatis via Midtrans.
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void loadInvoices()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          suppressHydrationWarning
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#0e7490] ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Menyinkronkan..." : "Perbarui status"}</span>
        </button>
      </div>

      <FormAlertBanner
        visible={Boolean(loadError)}
        title="Gagal memuat data invoice"
        description={loadError || ""}
        onClose={() => setLoadError(null)}
        className="mb-0"
      />

      {!isLoaded ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Memuat daftar invoice...</p>
        </div>
      ) : (
        <PartnerInvoiceTable
          invoices={invoices}
          filteredInvoices={filteredInvoices}
          searchTerm={searchTerm}
          statusFilter={statusFilter}
          onSearchChange={setSearchTerm}
          onStatusFilterChange={setStatusFilter}
          onCopyTrackingCode={(code) =>
            setToast({
              status: "visible",
              title: "Kode lacak disalin",
              description: `Kode lacak ${code} berhasil disalin.`,
            })
          }
        />
      )}
    </div>
  );
}

export default function InvoicePage() {
  if (!isInvoiceOrderEnabled()) {
    return <ModuleComingSoonView module="invoice" />;
  }
  return (
    <Suspense
      fallback={<div className="p-10 text-xs text-slate-500 text-center">Memuat daftar invoice...</div>}
    >
      <InvoicePageContent />
    </Suspense>
  );
}
