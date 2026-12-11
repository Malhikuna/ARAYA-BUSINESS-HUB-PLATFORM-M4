"use client";

import React, { useEffect, useState, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { IdCard, Phone, Mail, MapPin, AlertCircle, Pencil, Building2 } from "lucide-react";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import {
  findCustomerById,
  fetchCustomerByIdFromDatabase,
  detectCityFromAddress,
} from "@/lib/data/mock-customers";
import { normalizeInitialIndonesianPhone } from "@/lib/phone-format";
import { Customer } from "@/types/customer";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { BackLink } from "@/components/common/BackLink";
import { CustomerProfileSidebar } from "@/components/pelanggan/CustomerProfileSidebar";
import { useDevRole, getCustomerPartnerInfo, type DevUserRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { useVerifiedPartners } from "@/lib/auth/use-verified-partners";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

function LihatPelangganDetailView({
  customer,
  isAdmin = false,
  activeRole = "ADMIN",
}: {
  customer: Customer;
  isAdmin?: boolean;
  activeRole?: DevUserRole;
}) {
  const formattedPhone = normalizeInitialIndonesianPhone(customer.phone) || "Belum diisi";
  useVerifiedPartners();
  const partnerInfo = isAdmin ? getCustomerPartnerInfo(customer) : null;
  const detailSubtitle =
    activeRole === "PARTNER_PRODUCT"
      ? "Rincian informasi identitas dan kontak pelanggan untuk transaksi invoice serta pesanan."
      : activeRole === "PARTNER_SERVICE"
      ? "Rincian informasi identitas dan kontak pelanggan untuk penawaran, invoice, serta pesanan."
      : "Rincian informasi identitas dan kontak pelanggan untuk transaksi penjualan.";

  return (
    <>
      <Breadcrumb
        separator="/"
        items={[{ label: "Pelanggan", href: "/pelanggan" }, { label: "Detail Pelanggan" }]}
        className="mb-3"
      />
      <BackLink href="/pelanggan" label="Kembali ke daftar pelanggan" />

      <div className="mb-5">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold text-slate-900 tracking-tight">
          Detail data pelanggan
        </h1>
        <p className="text-xs text-slate-500 mt-1">{detailSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Read-Only Identity Card (8 cols) */}
        <div className="lg:col-span-8 bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-100 space-y-5">
          <div className="bg-[#f0f4fa] rounded-xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-sm">
              <IdCard className="w-4 h-4 text-[#19376d]" />
              <span>Informasi identitas pelanggan</span>
            </div>
            <span className="text-xs text-slate-500 font-mono font-semibold">
              ID: {customer.id}
            </span>
          </div>

          {isAdmin && partnerInfo && (
            <div>
              <span className="block text-xs font-semibold text-slate-800 mb-1.5">Partner pemilik</span>
              <div className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs sm:text-sm text-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 aria-hidden="true" className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">{partnerInfo.partnerName}</span>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                    partnerInfo.partnerType === "Produk"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-indigo-50 text-indigo-700"
                  }`}
                >
                  {partnerInfo.partnerType}
                </span>
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-slate-800 mb-1.5">Nama pelanggan</span>
            <div className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs sm:text-sm font-bold text-slate-900 flex items-center">
              {customer.name}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-800 mb-1.5">Nomor WhatsApp</span>
              <div className="w-full h-11 px-4 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs font-mono text-slate-800 flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{formattedPhone}</span>
              </div>
            </div>
            <div>
              <span className="block text-xs font-semibold text-slate-800 mb-1.5">Kota operasional</span>
              <div className="w-full h-11 px-4 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs text-slate-800 flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{detectCityFromAddress(customer.address || "", customer.city || "") || "—"}</span>
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-800 mb-1.5">Email</span>
            <div className="w-full h-11 px-4 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs text-slate-800 flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{customer.email?.trim() && customer.email.trim() !== "-" ? customer.email.trim().toLowerCase() : "—"}</span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-800 mb-1.5">Alamat lengkap</span>
            <div className="w-full min-h-24 p-4 rounded-xl bg-[#f8fafc] border border-slate-200/80 text-xs text-slate-700 leading-relaxed">
              {customer.address?.trim() ? customer.address : <span className="text-slate-400 italic">Belum diisi</span>}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <Link
              href="/pelanggan"
              className="px-5 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center transition-colors"
            >
              Kembali
            </Link>
            <Link
              href={`/pelanggan/ubah/${customer.id}`}
              className="px-5 h-10 rounded-xl bg-[#19376d] hover:bg-[#122852] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Ubah data</span>
            </Link>
          </div>
        </div>

        <CustomerProfileSidebar
          title="Profil kartu pelanggan"
          statusVariant="active"
          initials={customer.initials}
          displayName={customer.name}
          phoneText={formattedPhone}
          emailText={customer.email?.trim() && customer.email.trim() !== "-" ? customer.email.trim().toLowerCase() : "—"}
          addressText={customer.address?.trim() || "—"}
          isItalicPlaceholder={false}
          customerId={customer.id}
        />
      </div>
    </>
  );
}

function LihatPelangganContent() {
  const isMounted = useIsMounted();
  const routeParams = useParams<{ id: string }>();
  const customerId = routeParams?.id ? decodeURIComponent(routeParams.id) : "";
  const { activeRole, activePartnerId: sessionPartnerId, profile } = useDevRole();
  const activePartnerId = sessionPartnerId ?? undefined;

  const cachedCustomer = isMounted ? findCustomerById(customerId) : null;
  const [apiFetchState, setApiFetchState] = useState<{
    key: string;
    customer: Customer | null;
    forbidden: boolean;
    message?: string;
  } | null>(null);
  const fetchKey = `${customerId}:${activeRole}`;
  const needsApiFetch = Boolean(isMounted && !cachedCustomer && UUID_REGEX.test(customerId));

  useEffect(() => {
    if (!needsApiFetch) return;
    let active = true;
    fetchCustomerByIdFromDatabase(customerId).then((res) => {
      if (!active) return;
      setApiFetchState({
        key: fetchKey,
        customer: res.ok ? res.customer : null,
        forbidden: !res.ok && res.status === 403,
        message: !res.ok ? res.message : undefined,
      });
    });
    return () => {
      active = false;
    };
  }, [needsApiFetch, customerId, fetchKey]);

  const resolvedApi = apiFetchState?.key === fetchKey ? apiFetchState : null;
  const isLoadingApi = needsApiFetch && !resolvedApi;
  const customer = cachedCustomer || resolvedApi?.customer || null;
  const partnerInfo = customer ? getCustomerPartnerInfo(customer) : null;
  const itemPartnerId = customer ? customer.partnerId ?? partnerInfo?.partnerId : undefined;
  const isKnownStubPartner = Boolean(customer?.partnerId && partnerService.findVerifiedById(customer.partnerId));
  const isMismatchedRole = Boolean(
    resolvedApi?.forbidden ||
      (customer &&
        ((activePartnerId && itemPartnerId && itemPartnerId.toLowerCase() !== activePartnerId.toLowerCase()) ||
          ((!customer.partnerId || isKnownStubPartner) &&
            ((activeRole === "PARTNER_PRODUCT" && partnerInfo?.partnerRole !== "PARTNER_PRODUCT") ||
              (activeRole === "PARTNER_SERVICE" && partnerInfo?.partnerRole !== "PARTNER_SERVICE")))))
  );

  if (!isMounted || isLoadingApi) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat detail pelanggan...</p>
      </div>
    );
  }

  if (isMismatchedRole) {
    return (
      <AccessRestrictedCard
        title="Data Milik Partner Lain"
        description={
          resolvedApi?.message ||
          "Anda tidak memiliki izin untuk melihat data pelanggan milik partner lain."
        }
        roleLabel={profile.roleLabel}
        backHref="/pelanggan"
        backLabel="Kembali ke Daftar Pelanggan"
        breadcrumbItems={[{ label: "Pelanggan", href: "/pelanggan" }, { label: "Akses Dibatasi" }]}
      />
    );
  }

  if (!customer) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">Pelanggan Tidak Ditemukan</h2>
          <p className="text-xs text-slate-500 mt-1">
            Data pelanggan dengan ID tersebut tidak ditemukan atau telah dihapus.
          </p>
        </div>
        <Link
          href="/pelanggan"
          className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#19376d] text-white text-xs font-semibold hover:bg-[#122852] transition-colors"
        >
          Kembali ke daftar pelanggan
        </Link>
      </div>
    );
  }

  return <LihatPelangganDetailView customer={customer} isAdmin={activeRole === "ADMIN"} activeRole={activeRole} />;
}

export default function LihatPelangganPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500 flex items-center justify-center">Memuat detail pelanggan...</div>}>
      <LihatPelangganContent />
    </Suspense>
  );
}
