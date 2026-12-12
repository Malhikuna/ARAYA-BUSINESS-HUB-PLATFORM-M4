"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ModuleComingSoonView } from "@/components/common/ModuleComingSoonView";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { PartnerOrderTable } from "@/components/order/PartnerOrderTable";
import { OrderFilterStatus, OrderRecord } from "@/types/invoice-order";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import { normalizeOrderStatus, resolveTrackingCode } from "@/lib/invoice-order-helpers";
import { fetchPartnerOrdersResultApi } from "@/lib/data/invoice-order-api";
import { subscribeInvoiceOrderStore } from "@/lib/data/mock-invoices-orders";

function OrderPageContent() {
  const { activeRole, tipeUsaha } = useDevRole();
  const isProductPartner = activeRole === "PARTNER_PRODUCT" || tipeUsaha === "produk";
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderFilterStatus>("ALL");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({ status: "hidden", title: "", description: "" });

  const loadOrders = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetchPartnerOrdersResultApi();
      setOrders(res.items);
      setLoadError(res.ok ? null : res.message);
      setIsLoaded(true);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPartnerOrdersResultApi().then((res) => {
        if (!active) return;
        setOrders(res.items);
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

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((ord) => {
      const canonical = normalizeOrderStatus(ord.status);
      const matchStatus = statusFilter === "ALL" || canonical === statusFilter;
      const trackingCode = resolveTrackingCode(ord.tracking_code);
      const matchQuery =
        !q ||
        `${ord.order_number} ${ord.invoice_number} ${trackingCode} ${ord.title} ${ord.customer_name} ${ord.partner_name}`
          .toLowerCase()
          .includes(q);
      return matchStatus && matchQuery;
    });
  }, [orders, searchTerm, statusFilter]);

  return (
    <div className="space-y-6 pb-12">
      <ToastNotification
        status={toast.status}
        title={toast.title}
        description={toast.description}
        onDismiss={() => setToast((prev) => ({ ...prev, status: "hidden" }))}
      />

      <Breadcrumb items={[{ label: "Order" }]} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold tracking-tight text-slate-900">
            Daftar order
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Kelola progres pengerjaan pesanan (Baru, Diproses, Selesai). Semua order terbentuk
            otomatis setelah invoice lunas.
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void loadOrders()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 h-10 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          suppressHydrationWarning
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#0e7490] ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Menyinkronkan..." : "Perbarui"}</span>
        </button>
      </div>

      <FormAlertBanner
        visible={Boolean(loadError)}
        title="Gagal memuat data order"
        description={loadError || ""}
        onClose={() => setLoadError(null)}
        className="mb-0"
      />

      {!isLoaded ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Memuat daftar order...</p>
        </div>
      ) : (
        <PartnerOrderTable
          orders={orders}
          filteredOrders={filteredOrders}
          searchTerm={searchTerm}
          statusFilter={statusFilter}
          isProductPartner={isProductPartner}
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

export default function OrderPage() {
  if (!isInvoiceOrderEnabled()) {
    return <ModuleComingSoonView module="order" />;
  }
  return <OrderPageContent />;
}
