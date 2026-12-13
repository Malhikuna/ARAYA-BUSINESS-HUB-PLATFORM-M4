"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFreshForm } from "@/lib/use-fresh-form";
import { AccessRestrictedCard } from "@/components/common/AccessRestrictedCard";
import { QuotationRequiresPermintaanNotice } from "@/components/penawaran/QuotationRequiresPermintaanNotice";
import { QuotationCreateForm } from "@/components/penawaran/QuotationCreateForm";
import { PermintaanItem } from "@/types/permintaan";
import { useDevRole } from "@/lib/auth/dev-role";
import { getStoredPermintaan, hasCachedDbPermintaan } from "@/lib/data/mock-permintaan";
import { isServiceRequestApiId } from "@/lib/data/service-requests-mappers";
import { fetchServiceRequestPrefillResult } from "@/lib/data/quotation-workflow-api";

function TambahPenawaranGate({ onSaved }: { onSaved: (targetUrl: string) => void }) {
  const searchParams = useSearchParams();
  const { activeRole, profile } = useDevRole();
  const fromPermintaan =
    searchParams?.get("request_id") ||
    searchParams?.get("fromPermintaan") ||
    searchParams?.get("permintaan_id") ||
    "";
  const fetchKey = `${fromPermintaan}:${activeRole}`;

  const localPermintaan = useMemo<PermintaanItem | null>(() => {
    if (!fromPermintaan || !hasCachedDbPermintaan()) return null;
    const list = getStoredPermintaan();
    return (
      list.find(
        (item) =>
          item.id.toLowerCase() === fromPermintaan.toLowerCase() ||
          (item.displayCode || "").toLowerCase() === fromPermintaan.toLowerCase()
      ) || null
    );
  }, [fromPermintaan]);

  const [apiState, setApiState] = useState<{
    forKey: string;
    item: PermintaanItem | null;
    forbidden: boolean;
    message?: string;
  }>({
    forKey: "",
    item: null,
    forbidden: false,
  });
  const shouldFetchApi = isServiceRequestApiId(fromPermintaan);
  const resolvedApi = apiState.forKey === fetchKey ? apiState : null;
  const isLoadingApi = shouldFetchApi && !resolvedApi;
  const apiPermintaan = resolvedApi?.item || null;

  useEffect(() => {
    if (!shouldFetchApi) return;
    let active = true;
    fetchServiceRequestPrefillResult(fromPermintaan)
      .then((res) => {
        if (!active) return;
        setApiState({
          forKey: fetchKey,
          item: res.ok ? res.item : null,
          forbidden: !res.ok && res.status === 403,
          message: !res.ok ? res.message : undefined,
        });
      })
      .catch(() => {
        if (active) setApiState({ forKey: fetchKey, item: null, forbidden: false });
      });
    return () => {
      active = false;
    };
  }, [shouldFetchApi, fromPermintaan, fetchKey]);

  const permintaanData = resolvedApi?.forbidden ? null : apiPermintaan || localPermintaan;

  if (!fromPermintaan) return <QuotationRequiresPermintaanNotice />;
  if (isLoadingApi && !permintaanData) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat data permintaan jasa untuk prefill...</p>
      </div>
    );
  }
  if (resolvedApi?.forbidden) {
    return (
      <AccessRestrictedCard
        title="Data Milik Partner Lain"
        description={
          resolvedApi.message ||
          "Anda tidak memiliki izin untuk membuat penawaran dari permintaan jasa milik partner lain."
        }
        roleLabel={profile.roleLabel}
        backHref="/permintaan"
        backLabel="Kembali ke Daftar Permintaan"
        breadcrumbItems={[{ label: "Penawaran", href: "/penawaran" }, { label: "Akses Dibatasi" }]}
      />
    );
  }
  if (!permintaanData) return <QuotationRequiresPermintaanNotice missingId={fromPermintaan} />;

  return <QuotationCreateForm key={permintaanData.id} permintaanData={permintaanData} onSaved={onSaved} />;
}

export default function TambahPenawaranPage() {
  const { formKey, leaveForm } = useFreshForm();
  return (
    <Suspense fallback={<div className="p-12 text-xs text-slate-500 text-center">Memuat formulir penawaran...</div>}>
      <TambahPenawaranGate key={formKey} onSaved={(targetUrl) => leaveForm(targetUrl)} />
    </Suspense>
  );
}
