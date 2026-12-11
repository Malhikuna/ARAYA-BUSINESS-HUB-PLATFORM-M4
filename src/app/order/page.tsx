"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { ModuleComingSoonView } from "@/components/common/ModuleComingSoonView";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { PartnerOrderTable } from "@/components/order/PartnerOrderTable";
import { OrderFilterStatus, OrderRecord } from "@/types/invoice-order";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import { normalizeOrderStatus, resolveTrackingCode } from "@/lib/invoice-order-helpers";
import { fetchPartnerOrdersApi } from "@/lib/data/invoice-order-api";
import { subscribeInvoiceOrderStore } from "@/lib/data/mock-invoices-orders";

function OrderPageContent() {
  const { activeRole } = useDevRole();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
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
      const list = await fetchPartnerOrdersApi();
      setOrders(list);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPartnerOrdersApi().then((list) => {
        if (active) setOrders(list);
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
      const trackingCode = resolveTrackingCode(
        ord.tracking_code,
        ord.invoice_number || ord.order_number
      );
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

      <PartnerOrderTable
        orders={orders}
        filteredOrders={filteredOrders}
        searchTerm={searchTerm}
        statusFilter={statusFilter}
        onSearchChange={setSearchTerm}
        onStatusFilterChange={setStatusFilter}
        onCopyTrackingCode={(code) =>
          setToast({
            status: "visible",
            title: "Kode lacak disalin",
            description: `Kode lacak ${code} berhasil disalin ke clipboard.`,
          })
        }
      />
    </div>
  );
}

export default function OrderPage() {
  if (!isInvoiceOrderEnabled()) {
    return <ModuleComingSoonView module="order" />;
  }
  return <OrderPageContent />;
}
