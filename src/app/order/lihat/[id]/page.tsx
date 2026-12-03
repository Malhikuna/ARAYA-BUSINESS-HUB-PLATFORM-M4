"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import { ModuleComingSoonView } from "@/components/common/ModuleComingSoonView";
import { ToastNotification, ToastStatus } from "@/components/common/ToastNotification";
import { OrderDetailBody } from "@/components/order/OrderDetailBody";
import { OrderRecord, OrderStatus } from "@/types/invoice-order";
import { useDevRole } from "@/lib/auth/dev-role";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";
import { getOrderStatusLabel } from "@/lib/invoice-order-helpers";
import {
  fetchPartnerOrdersApi,
  updatePartnerOrderStatusApi,
} from "@/lib/data/invoice-order-api";
import { subscribeInvoiceOrderStore } from "@/lib/data/mock-invoices-orders";

function DetailOrderContent() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ? decodeURIComponent(params.id) : "";
  const { profile } = useDevRole();

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [confirmNextStatus, setConfirmNextStatus] = useState<OrderStatus | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [toast, setToast] = useState<{
    status: ToastStatus;
    title: string;
    description: string;
  }>({ status: "hidden", title: "", description: "" });

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPartnerOrdersApi().then((list) => {
        if (!active) return;
        const found =
          list.find(
            (item) =>
              item.id.toLowerCase() === orderId.toLowerCase() ||
              item.order_number.toLowerCase() === orderId.toLowerCase()
          ) || null;
        setOrder(found);
        setIsLoaded(true);
      });
    };
    load();
    const unsub = subscribeInvoiceOrderStore(load);
    return () => {
      active = false;
      unsub();
    };
  }, [orderId]);

  if (!isLoaded) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat detail order...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">Order tidak ditemukan</h2>
          <p className="text-xs text-slate-500 mt-1">Data order tidak tersedia di sistem.</p>
        </div>
        <Link
          href="/order"
          className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#19376d] text-white text-xs font-semibold hover:bg-[#122852] transition-colors"
        >
          Kembali ke daftar order
        </Link>
      </div>
    );
  }

  const handleConfirmUpdate = async () => {
    if (!confirmNextStatus || isUpdating) return;
    setIsUpdating(true);
    try {
      const res = await updatePartnerOrderStatusApi(
        order,
        confirmNextStatus,
        `${profile.name} (${profile.roleLabel})`
      );
      setConfirmNextStatus(null);
      if (!res.ok) {
        setToast({ status: "visible", title: "Perubahan status ditolak", description: res.message });
        return;
      }
      setOrder(res.order);
      setToast({
        status: "visible",
        title: "Status order diperbarui",
        description: `Order ${order.order_number} kini berstatus ${getOrderStatusLabel(confirmNextStatus)}.`,
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCopyTrackingCode = (code: string) => {
    void navigator.clipboard?.writeText(code).catch(() => {});
    setToast({
      status: "visible",
      title: "Kode lacak disalin",
      description: `Kode lacak ${code} berhasil disalin ke clipboard.`,
    });
  };

  return (
    <div className="space-y-6 pb-12">
      <ToastNotification
        status={toast.status}
        title={toast.title}
        description={toast.description}
        onDismiss={() => setToast((prev) => ({ ...prev, status: "hidden" }))}
      />

      <Breadcrumb
        items={[{ label: "Order", href: "/order" }, { label: order.order_number }]}
        separator="/"
      />

      <BackLink href="/order" label="Kembali ke daftar order" />

      <OrderDetailBody
        order={order}
        onSelectNextStatus={setConfirmNextStatus}
        onCopyTrackingCode={handleCopyTrackingCode}
      />

      <ConfirmationModal
        open={Boolean(confirmNextStatus)}
        title={confirmNextStatus === "diproses" ? "Proses order sekarang?" : "Tandai order Selesai?"}
        subtitle="Konfirmasi pembaruan status order (UC-08)"
        description={
          confirmNextStatus === "diproses"
            ? "Status order akan diperbarui menjadi Diproses dan waktu perubahan dicatat."
            : "Order berstatus Selesai bersifat final dan tidak dapat diubah lagi (BR-09)."
        }
        confirmLabel={isUpdating ? "Menyimpan..." : "Ya, perbarui status"}
        variant="primary"
        onConfirm={() => void handleConfirmUpdate()}
        onCancel={() => !isUpdating && setConfirmNextStatus(null)}
      />
    </div>
  );
}

export default function DetailOrderPage() {
  if (!isInvoiceOrderEnabled()) {
    return <ModuleComingSoonView module="order" />;
  }
  return (
    <Suspense fallback={<div className="p-10 text-xs text-slate-500 text-center">Memuat order...</div>}>
      <DetailOrderContent />
    </Suspense>
  );
}
