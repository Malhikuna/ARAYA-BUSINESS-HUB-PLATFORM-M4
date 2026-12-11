"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, MessageCircle, RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { ModuleComingSoonView } from "@/components/common/ModuleComingSoonView";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { InvoiceStatusBadge } from "@/components/invoice/InvoiceStatusBadge";
import { InvoiceDetailBody } from "@/components/invoice/InvoiceDetailBody";
import { InvoiceDetailSidebar } from "@/components/invoice/InvoiceDetailSidebar";
import { InvoiceRecord } from "@/types/invoice-order";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import { buildInvoiceWhatsAppUrl } from "@/lib/invoice-order-helpers";
import {
  fetchPartnerInvoiceDetailResultApi,
  fetchPartnerInvoicesApi,
  sendInvoiceViaWhatsAppApi,
} from "@/lib/data/invoice-order-api";
import { subscribeInvoiceOrderStore } from "@/lib/data/mock-invoices-orders";

function DetailInvoiceContent() {
  const params = useParams<{ id: string }>();
  const invoiceId = params?.id ? decodeURIComponent(params.id) : "";
  const { activeRole, profile } = useDevRole();

  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({ status: "hidden", title: "", description: "" });

  const fetchLatestInvoice = useCallback(
    async (notify = false) => {
      setIsRefreshing(true);
      try {
        const direct = await fetchPartnerInvoiceDetailResultApi(invoiceId);
        if (!direct.ok && direct.status === 403) {
          setInvoice(null);
          setForbiddenMessage(direct.message);
          setIsLoaded(true);
          return;
        }
        setForbiddenMessage(null);
        let found: InvoiceRecord | null = direct.ok ? direct.data : null;
        if (!found) {
          const list = await fetchPartnerInvoicesApi();
          found =
            list.find(
              (item) =>
                item.id.toLowerCase() === invoiceId.toLowerCase() ||
                item.invoice_number.toLowerCase() === invoiceId.toLowerCase()
            ) || null;
        }
        setInvoice(found);
        setIsLoaded(true);
        if (notify && found) {
          setToast({
            status: "visible",
            title: "Status invoice diperbarui",
            description: `Data terbaru untuk ${found.invoice_number} telah disinkronkan.`,
          });
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [invoiceId]
  );

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPartnerInvoiceDetailResultApi(invoiceId).then(async (direct) => {
        if (!active) return;
        if (!direct.ok && direct.status === 403) {
          setInvoice(null);
          setForbiddenMessage(direct.message);
          setIsLoaded(true);
          return;
        }
        setForbiddenMessage(null);
        if (direct.ok) {
          setInvoice(direct.data);
          setIsLoaded(true);
          return;
        }
        const list = await fetchPartnerInvoicesApi();
        if (!active) return;
        const found =
          list.find(
            (item) =>
              item.id.toLowerCase() === invoiceId.toLowerCase() ||
              item.invoice_number.toLowerCase() === invoiceId.toLowerCase()
          ) || null;
        setInvoice(found);
        setIsLoaded(true);
      });
    };
    load();
    try {
      const createdInvNumber = sessionStorage.getItem("araya_invoice_created_toast");
      if (createdInvNumber) {
        sessionStorage.removeItem("araya_invoice_created_toast");
        queueMicrotask(() =>
          setToast({
            status: "visible",
            title: "Invoice dibuat",
            description:
              createdInvNumber !== "1"
                ? `Invoice ${createdInvNumber} berhasil dibuat dengan status Belum lunas dan siap dikirim ke WhatsApp customer.`
                : "Invoice berhasil dibuat dengan status Belum lunas dan siap dikirim ke WhatsApp customer.",
          })
        );
      }
    } catch {
      /* ignore storage errors */
    }
    const unsub = subscribeInvoiceOrderStore(load);
    return () => {
      active = false;
      unsub();
    };
  }, [invoiceId, activeRole]);

  const handleSendWhatsApp = async () => {
    if (!invoice) return;
    const apiResult = await sendInvoiceViaWhatsAppApi(invoice.id);
    const url = apiResult?.whatsappUrl || buildInvoiceWhatsAppUrl(invoice);
    if (apiResult?.invoice) {
      setInvoice(apiResult.invoice);
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setToast({
      status: "visible",
      title: "WhatsApp dibuka",
      description: `Pesan invoice ${invoice.invoice_number} siap dikirim ke ${invoice.customer_name}.`,
    });
  };

  const handleCopyTrackingCode = (code: string) => {
    setToast({
      status: "visible",
      title: "Kode lacak disalin",
      description: `Kode lacak ${code} berhasil disalin ke clipboard.`,
    });
  };

  if (!isLoaded) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat detail invoice...</p>
      </div>
    );
  }

  if (forbiddenMessage) {
    return (
      <AccessRestrictedCard
        title="Data Milik Partner Lain"
        description={forbiddenMessage}
        roleLabel={profile.roleLabel}
        backHref="/invoice"
        backLabel="Kembali ke Daftar Invoice"
        breadcrumbItems={[{ label: "Invoice", href: "/invoice" }, { label: "Akses Dibatasi" }]}
      />
    );
  }

  if (!invoice) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">
            Invoice tidak ditemukan
          </h2>
          <p className="text-xs text-slate-500 mt-1">Data invoice tidak tersedia di sistem.</p>
        </div>
        <Link
          href="/invoice"
          className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#19376d] text-white text-xs font-semibold hover:bg-[#122852] transition-colors"
        >
          Kembali ke daftar invoice
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      <ToastNotification
        status={toast.status}
        title={toast.title}
        description={toast.description}
        onDismiss={() => setToast((prev) => ({ ...prev, status: "hidden" }))}
      />

      <Breadcrumb
        items={[
          { label: "Invoice", href: "/invoice" },
          { label: invoice.invoice_number },
        ]}
        separator="/"
      />

      <BackLink href="/invoice" label="Kembali ke daftar invoice" />

      {/* Header Judul + Aksi Utama */}
      <div className="flex flex-col @2xl:flex-row @2xl:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-heading font-bold tracking-tight text-slate-900">
              Invoice {invoice.invoice_number}
            </h1>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
          <p className="text-xs sm:text-sm text-slate-500">{invoice.title}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => void handleSendWhatsApp()}
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs transition-colors cursor-pointer"
            suppressHydrationWarning
          >
            <MessageCircle className="w-4 h-4 text-[#0e7490]" aria-hidden="true" />
            <span>Kirim invoice ke WhatsApp</span>
          </button>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void fetchLatestInvoice(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            suppressHydrationWarning
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#19376d] ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? "Memeriksa..." : "Perbarui status"}</span>
          </button>
        </div>
      </div>

      {/* Layout 2 Kolom (8 kiri + 4 kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <InvoiceDetailBody invoice={invoice} />
        </div>
        <div className="lg:col-span-4">
          <InvoiceDetailSidebar
            invoice={invoice}
            onCopyTrackingCode={handleCopyTrackingCode}
            onSendWhatsApp={() => void handleSendWhatsApp()}
          />
        </div>
      </div>
    </div>
  );
}

export default function DetailInvoicePage() {
  if (!isInvoiceOrderEnabled()) {
    return <ModuleComingSoonView module="invoice" />;
  }
  return (
    <Suspense
      fallback={<div className="p-10 text-xs text-slate-500 text-center">Memuat invoice...</div>}
    >
      <DetailInvoiceContent />
    </Suspense>
  );
}
