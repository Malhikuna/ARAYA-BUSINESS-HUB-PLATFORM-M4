"use client";

import React, { useState, useMemo, useEffect, useCallback, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import {
  initialCustomers, detectCityFromAddress, normalizePhoneDigits, subscribeCustomerStorage,
  getStoredCustomers, getServerStoredCustomers, getStoredCustomerUpdates, getServerStoredCustomerUpdates,
  getStoredDeletedCustomers, getServerStoredDeletedCustomers, getCustomersDbSynced, getServerCustomersDbSynced,
  deleteCustomerFromStorage, syncCustomersFromDatabase,
} from "@/lib/data/mock-customers";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { Customer } from "@/types/customer";
import { formatTanggalWaktu } from "@/lib/format";
import { downloadCustomerReportPdf } from "@/lib/export-customer-pdf";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { FormAlertBanner } from "@/components/common/FormAlertBanner";
import { ToastNotification, ToastStatus, ToastVariant } from "@/components/common/ToastNotification";
import { CustomerTableCard } from "@/components/pelanggan/CustomerTableCard";
import { CustomerDeleteModal } from "@/components/pelanggan/CustomerDeleteModal";
import { CustomerExportPdfModal } from "@/components/pelanggan/CustomerExportPdfModal";
import { useDevRole, getCustomerPartnerInfo } from "@/lib/auth/dev-role";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";

const ITEMS_PER_PAGE = 10;
let cachedClock = 0;

function subscribeToClock(callback: () => void) {
  cachedClock = Date.now();
  const interval = setInterval(() => { cachedClock = Date.now(); callback(); }, 60000);
  return () => clearInterval(interval);
}
const getClockSnapshot = () => (cachedClock === 0 && typeof window !== "undefined" ? (cachedClock = Date.now()) : cachedClock);
const getServerClockSnapshot = () => 0;

function DaftarPelangganContent() {
  const currentTime = useSyncExternalStore(subscribeToClock, getClockSnapshot, getServerClockSnapshot);
  const rawSaved = useSyncExternalStore(subscribeCustomerStorage, getStoredCustomers, getServerStoredCustomers);
  const rawUpdates = useSyncExternalStore(subscribeCustomerStorage, getStoredCustomerUpdates, getServerStoredCustomerUpdates);
  const rawDeleted = useSyncExternalStore(subscribeCustomerStorage, getStoredDeletedCustomers, getServerStoredDeletedCustomers);
  const rawDbSynced = useSyncExternalStore(subscribeCustomerStorage, getCustomersDbSynced, getServerCustomersDbSynced);
  const { isDev, activeRole, activePartnerId } = useDevRole();
  const verifiedPartners = useVerifiedPartners();

  const savedCustomers = useMemo<Customer[]>(() => { try { return JSON.parse(rawSaved); } catch { return []; } }, [rawSaved]);
  const updatedCustomers = useMemo<Record<string, Customer>>(() => { try { return JSON.parse(rawUpdates); } catch { return {}; } }, [rawUpdates]);
  const deletedCustomerIds = useMemo<string[]>(() => { try { return JSON.parse(rawDeleted); } catch { return []; } }, [rawDeleted]);

  const [toastConfig, setToastConfig] = useState<{
    title: string;
    description: string;
    variant: ToastVariant;
  }>({
    title: "Pelanggan tersimpan",
    description: "Data sudah tersedia untuk transaksi penjualan.",
    variant: "success",
  });
  const [toastStatus, setToastStatus] = useState<ToastStatus>("hidden");
  const [actionError, setActionError] = useState<string | null>(null);

  const showToast = useCallback(
    (title: string, description: string, variant: ToastVariant = "success") => {
      setToastConfig({ title, description, variant });
      setToastStatus("visible");
      if (typeof window !== "undefined" && window.scrollY > 100) window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  // Re-sync pelanggan dari database setiap kali role aktif berubah (BR-03)
  useEffect(() => {
    void syncCustomersFromDatabase();
  }, [activeRole]);

  useEffect(() => {
    const consumeFlashToast = () => {
      try {
        const deniedMsg = sessionStorage.getItem("araya_customer_access_denied_msg");
        if (deniedMsg) {
          sessionStorage.removeItem("araya_customer_access_denied_msg");
          showToast("Akses Dibatasi", deniedMsg, "warning");
          return;
        }
        const flag = sessionStorage.getItem("araya_show_toast");
        if (!flag) return;
        const toastName = sessionStorage.getItem("araya_toast_name") || "Pelanggan";
        sessionStorage.removeItem("araya_show_toast");
        sessionStorage.removeItem("araya_toast_name");
        if (flag === "updated") {
          showToast("Perubahan pelanggan tersimpan", `Data "${toastName}" berhasil diperbarui.`);
        } else {
          const desc =
            activeRole === "PARTNER_PRODUCT"
              ? "Data pelanggan sudah tersedia untuk transaksi invoice dan order."
              : "Data sudah tersedia untuk penawaran, invoice, dan order.";
          showToast("Pelanggan tersimpan", desc);
        }
      } catch { /* ignore */ }
    };
    const timerId = window.setTimeout(consumeFlashToast, 20);
    window.addEventListener("araya-storage-update", consumeFlashToast);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener("araya-storage-update", consumeFlashToast);
    };
  }, [showToast, activeRole]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCity, setSelectedCity] = useState("Semua kota");
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>("Semua partner");
  const [currentPage, setCurrentPage] = useState(1);
  const [isExportPreviewOpen, setIsExportPreviewOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isDev) return;
    const onRoleChange = () => {
      setCustomerToDelete(null);
      setActionError(null);
      setIsExportPreviewOpen(false);
      setSelectedCity("Semua kota");
      setSelectedPartnerId("Semua partner");
      setCurrentPage(1);
    };
    window.addEventListener("araya-dev-role-change", onRoleChange);
    return () => window.removeEventListener("araya-dev-role-change", onRoleChange);
  }, [isDev]);

  const handleDismiss = useCallback(() => {
    setToastStatus("exiting");
    setTimeout(() => setToastStatus("hidden"), 320);
  }, []);

  const customerList = useMemo(() => {
    const hasDbSynced = rawDbSynced === "true" || savedCustomers.some((c) => !c.id.startsWith("CUST-"));
    const baseList = hasDbSynced
      ? savedCustomers
      : savedCustomers.length > 0
      ? [
          ...savedCustomers,
          ...initialCustomers.filter(
            (c) => !savedCustomers.some((s) => s.id === c.id || s.name.toLowerCase() === c.name.toLowerCase())
          ),
        ]
      : initialCustomers;
    const afterUpdates = Object.keys(updatedCustomers).length > 0
      ? baseList.map((item) => (updatedCustomers[item.id] ? { ...item, ...updatedCustomers[item.id] } : item))
      : baseList;
    const allActive = deletedCustomerIds.length > 0 ? afterUpdates.filter((item) => !deletedCustomerIds.includes(item.id)) : afterUpdates;
    const roleFiltered =
      activeRole === "PARTNER_PRODUCT" || activeRole === "PARTNER_SERVICE"
        ? allActive.filter((item) => {
            if (activePartnerId && item.partnerId) {
              return item.partnerId.toLowerCase() === activePartnerId.toLowerCase();
            }
            return activePartnerId ? getCustomerPartnerInfo(item).partnerRole === activeRole : true;
          })
        : allActive;
    return [...roleFiltered]
      .map((item) => {
        const resolvedCity = detectCityFromAddress(item.address || "", item.city || "");
        return item.city === resolvedCity ? item : { ...item, city: resolvedCity };
      })
      .sort((a, b) => {
        if (a.isNew && !b.isNew) return -1;
        if (!a.isNew && b.isNew) return 1;
        const rawA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const rawB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        const timeA = Number.isFinite(rawA) ? rawA : 0;
        const timeB = Number.isFinite(rawB) ? rawB : 0;
        return timeB - timeA;
      });
  }, [rawDbSynced, savedCustomers, updatedCustomers, deletedCustomerIds, activeRole, activePartnerId]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    customerList.forEach((c) => {
      const city = c.city || detectCityFromAddress(c.address || "", "");
      if (city && city.trim()) set.add(city.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [customerList]);

  const filteredCustomers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    const termDigits = term.replace(/\D/g, "");
    const partnerMap = new Map(verifiedPartners.map((partner) => [partner.partner_id.toLowerCase(), partner]));

    return customerList.filter((item) => {
      const pInfo = getCustomerPartnerInfo(item);
      const hydratedPartner = item.partnerId ? partnerMap.get(item.partnerId.toLowerCase()) : undefined;
      const partnerName = hydratedPartner?.nama_usaha ?? pInfo.partnerName;
      const partnerType = hydratedPartner
        ? hydratedPartner.tipe_usaha === "PRODUCT"
          ? "Produk"
          : "Jasa"
        : pInfo.partnerType;
      const partnerText = activeRole === "ADMIN" ? `${partnerName} ${partnerType} partner ${partnerType}` : "";
      const formattedPhone = normalizeInitialIndonesianPhone(item.phone || "");
      const haystack = `${item.name} ${item.initials || ""} ${item.phone || ""} ${formattedPhone} ${item.email || ""} ${item.address || ""} ${item.city || ""} ${partnerText}`.toLowerCase();
      const rawDigits = (item.phone || "").replace(/\D/g, "");
      const localDigits = normalizePhoneDigits(item.phone || "");
      const matchSearch =
        !term ||
        haystack.includes(term) ||
        (termDigits.length >= 3 && (rawDigits.includes(termDigits) || localDigits.includes(termDigits)));
      const matchCity = selectedCity === "Semua kota" || item.city === selectedCity;
      const matchPartner =
        activeRole !== "ADMIN" ||
        selectedPartnerId === "Semua partner" ||
        pInfo.partnerId.toLowerCase() === selectedPartnerId.toLowerCase();
      return matchSearch && matchCity && matchPartner;
    });
  }, [customerList, searchTerm, selectedCity, selectedPartnerId, activeRole, verifiedPartners]);

  const totalPages = Math.ceil(filteredCustomers.length / ITEMS_PER_PAGE) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, filteredCustomers.length);
  const currentData = filteredCustomers.slice(startIndex, endIndex);

  const recentNewCount = useMemo(() => customerList.filter((c) => Boolean(c.isNew)).length, [customerList]);
  const totalCount = customerList.length;
  const activeCount = useMemo(() => customerList.filter((c) => Boolean(c.phone?.trim())).length, [customerList]);
  const newThisMonthCount = useMemo(() => {
    const now = currentTime > 0 ? new Date(currentTime) : new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    return customerList.filter((c) => {
      if (c.isNew) return true;
      if (!c.createdAt) return false;
      const d = new Date(c.createdAt);
      return !isNaN(d.getTime()) && d.getMonth() === month && d.getFullYear() === year;
    }).length;
  }, [customerList, currentTime]);

  const handleConfirmExportPdf = () => {
    downloadCustomerReportPdf({
      customers: filteredCustomers,
      totalRegistered: totalCount,
      activeCustomers: activeCount,
      selectedCity,
      searchTerm,
      isAdmin: activeRole === "ADMIN",
      selectedPartnerId,
    });
    setIsExportPreviewOpen(false);
    showToast("Laporan PDF berhasil diunduh", `${filteredCustomers.length} data pelanggan telah diekspor ke dalam dokumen PDF.`);
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!customerToDelete || isDeleting) return;
    const target = customerToDelete;
    setIsDeleting(true);
    setActionError(null);
    try {
      const result = await deleteCustomerFromStorage(target.id);
      setCustomerToDelete(null);
      if (!result.ok) {
        setActionError(result.message || `Gagal menghapus data pelanggan "${target.name}".`);
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      showToast("Pelanggan berhasil dihapus", `Data "${target.name}" telah dihapus dari daftar pelanggan.`);
    } finally {
      setIsDeleting(false);
    }
  };

  const previewDateLabel = useMemo(() => {
    const refTime = currentTime > 0 ? new Date(currentTime) : new Date("2026-11-01T13:30:00+07:00");
    return formatTanggalWaktu(refTime);
  }, [currentTime]);

  return (
    <>
      <ToastNotification
        status={toastStatus}
        title={toastConfig.title}
        description={toastConfig.description}
        variant={toastConfig.variant}
        onDismiss={handleDismiss}
      />
      <Breadcrumb separator="/" items={[{ label: "Pelanggan" }]} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 mb-4 sm:mb-6 min-h-16.5 relative">
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold text-slate-900 tracking-tight shrink-0">Daftar pelanggan</h1>
        <div className="w-full sm:w-auto flex items-center justify-end min-h-13">
          <Link href="/pelanggan/tambah" className="inline-flex items-center justify-center px-5 h-10 sm:h-11 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold shadow-xs transition-all w-full sm:w-auto animate-fade-in">
            <span>Tambah pelanggan</span>
          </Link>
        </div>
      </div>

      <FormAlertBanner
        visible={Boolean(actionError)}
        title="Gagal menghapus pelanggan"
        description={actionError || ""}
        onClose={() => setActionError(null)}
      />

      <CustomerTableCard
        totalCount={totalCount} activeCount={activeCount} recentNewCount={recentNewCount} newThisMonthCount={newThisMonthCount}
        searchTerm={searchTerm} selectedCity={selectedCity} availableCities={availableCities}
        selectedPartnerId={selectedPartnerId} currentData={currentData}
        filteredCount={filteredCustomers.length} safeCurrentPage={safeCurrentPage} totalPages={totalPages}
        startIndex={startIndex} endIndex={endIndex}
        onSearchChange={(val) => { setSearchTerm(val); setCurrentPage(1); }}
        onCityChange={(val) => { setSelectedCity(val); setCurrentPage(1); }}
        onPartnerFilterChange={(val) => { setSelectedPartnerId(val); setCurrentPage(1); }}
        onPageChange={(page) => page >= 1 && page <= totalPages && setCurrentPage(page)}
        onOpenExportPreview={() => setIsExportPreviewOpen(true)}
        onRequestDelete={(cust) => setCustomerToDelete(cust)}
      />

      <CustomerExportPdfModal
        open={isExportPreviewOpen}
        isAdmin={activeRole === "ADMIN"}
        filteredCustomers={filteredCustomers}
        totalCount={totalCount}
        activeCount={activeCount}
        selectedPartnerId={selectedPartnerId}
        selectedCity={selectedCity}
        searchTerm={searchTerm}
        previewDateLabel={previewDateLabel}
        onClose={() => setIsExportPreviewOpen(false)}
        onConfirmDownload={handleConfirmExportPdf}
      />

      <CustomerDeleteModal
        customer={customerToDelete}
        activeRole={activeRole}
        isDeleting={isDeleting}
        onCancel={() => setCustomerToDelete(null)}
        onConfirm={() => void handleConfirmDeleteCustomer()}
      />
    </>
  );
}

export default function DaftarPelangganPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">Memuat data pelanggan...</div>}>
      <DaftarPelangganContent />
    </Suspense>
  );
}
