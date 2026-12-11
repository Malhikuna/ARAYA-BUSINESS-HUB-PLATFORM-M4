"use client";

import React from "react";
import { useFreshForm } from "@/lib/use-fresh-form";
import {
  getCustomerInitials,
  detectCityFromAddress,
  sanitizePhoneForApi,
  saveNewCustomerToStorage,
} from "@/lib/data/mock-customers";
import { Customer, CustomerForm, CustomerPartnerRole, CustomerSource } from "@/types/customer";
import { CustomerFormView } from "@/components/pelanggan/CustomerFormView";
import { buildClientAuthHeaders } from "@/lib/auth/client-auth-header";
import { useDevRole, saveCustomerPartnerRole } from "@/lib/auth/dev-role";
import { partnerService } from "@/lib/services/partner-directory";
import { parseCustomerApiError } from "@/lib/customer-api-error";

export default function TambahPelangganPage() {
  const { formKey, leaveForm } = useFreshForm();
  const { activeRole } = useDevRole();
  const customerSource: CustomerSource = activeRole === "ADMIN" ? "Input admin" : "Input partner";
  const defaultPartnerRecord =
    activeRole === "PARTNER_SERVICE" || activeRole === "PARTNER_PRODUCT"
      ? partnerService.resolveDefaultPartnerForRole(activeRole)
      : undefined;

  const handleConfirmSave = async (form: CustomerForm) => {
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanPhone = sanitizePhoneForApi(form.phone);
    const cleanAddress = form.address.trim();
    const selectedPartner =
      partnerService.findVerifiedById(form.partnerId) ?? defaultPartnerRecord;
    const resolvedPartnerId = selectedPartner?.partner_id;
    const resolvedPartnerRole: CustomerPartnerRole | undefined = selectedPartner?.partnerRole;

    try {
      const res = await fetch("/api/m4/v1/customers", {
        method: "POST",
        headers: buildClientAuthHeaders(true),
        body: JSON.stringify({
          name: form.name.trim(),
          email: cleanEmail || null,
          phone: cleanPhone,
          address: cleanAddress || null,
          partner_id: resolvedPartnerId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return parseCustomerApiError(res.status, json, "Gagal menyimpan data pelanggan.");
      }

      const newCust: Customer = {
        id: json.data?.id || `CUST-${Date.now()}`,
        partnerId: json.data?.partner_id || resolvedPartnerId,
        name: form.name.trim(),
        initials: getCustomerInitials(form.name, 2),
        avatarBg: "bg-blue-100 text-blue-700",
        phone: cleanPhone,
        email: cleanEmail,
        address: cleanAddress,
        city: detectCityFromAddress(cleanAddress, ""),
        source: customerSource,
        partnerRole: resolvedPartnerRole,
        isNew: true,
        createdAt: new Date().toISOString(),
      };

      if (resolvedPartnerRole) {
        saveCustomerPartnerRole(newCust.id, newCust.phone, resolvedPartnerRole);
      }
      saveNewCustomerToStorage(newCust, true);
      leaveForm("/pelanggan");
    } catch {
      return {
        field: "name" as const,
        error: "Gagal terhubung ke server. Periksa koneksi Anda lalu coba simpan lagi.",
      };
    }
  };

  return <CustomerFormView key={`${formKey}-${activeRole}`} mode="create" onConfirmSave={handleConfirmSave} />;
}
