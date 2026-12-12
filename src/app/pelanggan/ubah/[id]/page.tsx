"use client";

import React, { useEffect, useState, useSyncExternalStore, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import {
  findCustomerById,
  fetchCustomerByIdFromDatabase,
  getCustomerInitials,
  detectCityFromAddress,
  sanitizePhoneForApi,
  saveUpdatedCustomerToStorage,
} from "@/lib/data/mock-customers";
import { buildClientAuthHeaders } from "@/lib/auth/client-auth-header";
import { Customer, CustomerForm } from "@/types/customer";
import { CustomerFormView } from "@/components/pelanggan/CustomerFormView";
import { useDevRole, getCustomerPartnerInfo, saveCustomerPartnerRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { useFreshForm } from "@/lib/use-fresh-form";
import { parseCustomerApiError } from "@/lib/customer-api-error";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

function UbahPelangganContent() {
  const { formKey, leaveForm } = useFreshForm();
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
        <p className="text-xs text-slate-500 font-medium">Memuat data pelanggan...</p>
      </div>
    );
  }

  if (isMismatchedRole) {
    const rawMsg =
      resolvedApi?.message ||
      "Anda tidak memiliki izin untuk mengubah data pelanggan milik partner lain.";
    const description = rawMsg.replace(/untuk mengakses /i, "untuk mengubah ");
    return (
      <AccessRestrictedCard
        title="Data Milik Partner Lain"
        description={description}
        roleLabel={profile.roleLabel}
        backHref="/pelanggan"
        backLabel="Kembali ke Daftar Pelanggan"
        breadcrumbItems={[{ label: "Pelanggan", href: "/pelanggan" }, { label: "Akses Dibatasi" }]}
      />
    );
  }

  if (!customer || !partnerInfo) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">Pelanggan Tidak Ditemukan</h2>
          <p className="text-xs text-slate-500 mt-1">
            Data pelanggan dengan ID tersebut tidak ditemukan di daftar.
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

  const cleanPhone = customer.phone.trim();

  const handleConfirmSave = async (form: CustomerForm) => {
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanPhoneInput = sanitizePhoneForApi(form.phone);
    const cleanAddress = form.address.trim();
    if (UUID_REGEX.test(customer.id)) {
      try {
        const res = await fetch(`/api/m4/v1/customers/${customer.id}`, {
          method: "PUT",
          headers: buildClientAuthHeaders(true),
          body: JSON.stringify({
            name: form.name.trim(),
            email: cleanEmail || null,
            phone: cleanPhoneInput,
            address: cleanAddress || null,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return parseCustomerApiError(res.status, json, "Gagal memperbarui data pelanggan.");
        }
      } catch {
        return {
          field: "name" as const,
          error: "Gagal terhubung ke server. Periksa koneksi Anda lalu coba simpan lagi.",
        };
      }
    }

    const resolvedPartnerRole = customer.partnerRole ?? partnerInfo.partnerRole;
    const updatedCustomer: Customer = {
      id: customer.id,
      partnerId: customer.partnerId ?? partnerInfo.partnerId,
      name: form.name.trim(),
      initials: getCustomerInitials(form.name, 2),
      avatarBg: customer.avatarBg || "bg-blue-100 text-blue-700",
      phone: cleanPhoneInput,
      email: cleanEmail,
      address: cleanAddress,
      city: detectCityFromAddress(cleanAddress, customer.city || ""),
      source: customer.source,
      partnerRole: resolvedPartnerRole,
      createdAt: customer.createdAt || new Date().toISOString(),
    };

    saveCustomerPartnerRole(updatedCustomer.id, updatedCustomer.phone, resolvedPartnerRole);
    saveUpdatedCustomerToStorage(updatedCustomer, true);
    leaveForm("/pelanggan");
  };

  return (
    <CustomerFormView
      key={`${customer.id}-${formKey}-${activeRole}`}
      mode="edit"
      customerId={customer.id}
      fallbackName={customer.name}
      initialValues={{
        partnerId: customer.partnerId ?? partnerInfo.partnerId,
        name: customer.name,
        phone: cleanPhone,
        email: customer.email === "-" ? "" : customer.email.toLowerCase(),
        address: customer.address,
      }}
      onConfirmSave={handleConfirmSave}
    />
  );
}

export default function UbahPelangganPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs text-slate-400 flex items-center justify-center">
          Memuat data pelanggan...
        </div>
      }
    >
      <UbahPelangganContent />
    </Suspense>
  );
}
