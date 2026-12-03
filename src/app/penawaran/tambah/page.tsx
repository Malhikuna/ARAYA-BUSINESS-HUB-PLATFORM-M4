"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFreshForm } from "@/lib/use-fresh-form";
import { QuotationRequiresPermintaanNotice } from "@/components/penawaran/QuotationRequiresPermintaanNotice";
import { QuotationCreateForm } from "@/components/penawaran/QuotationCreateForm";
import { PermintaanItem } from "@/types/permintaan";
import { getStoredPermintaan } from "@/lib/data/mock-permintaan";
import { fetchServiceRequestPrefill, isUuid } from "@/lib/data/quotation-workflow-api";

function TambahPenawaranGate({ onSaved }: { onSaved: (targetUrl: string) => void }) {
  const searchParams = useSearchParams();
  const fromPermintaan =
    searchParams?.get("request_id") ||
    searchParams?.get("fromPermintaan") ||
    searchParams?.get("permintaan_id") ||
    "";

  const localPermintaan = useMemo<PermintaanItem | null>(() => {
    if (!fromPermintaan) return null;
    const list = getStoredPermintaan();
    return list.find((item) => item.id.toLowerCase() === fromPermintaan.toLowerCase()) || null;
  }, [fromPermintaan]);

  const [apiPermintaan, setApiPermintaan] = useState<PermintaanItem | null>(null);
  const [isLoadingApi, setIsLoadingApi] = useState<boolean>(() => isUuid(fromPermintaan));

  useEffect(() => {
    if (!isUuid(fromPermintaan)) return;
    let active = true;
    fetchServiceRequestPrefill(fromPermintaan)
      .then((found) => {
        if (active) setApiPermintaan(found);
      })
      .finally(() => {
        if (active) setIsLoadingApi(false);
      });
    return () => {
      active = false;
    };
  }, [fromPermintaan]);

  const permintaanData = apiPermintaan || localPermintaan;

  if (!fromPermintaan) return <QuotationRequiresPermintaanNotice />;
  if (isLoadingApi && !permintaanData) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-100 shadow-xs text-center max-w-md mx-auto my-12 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#19376d] border-t-transparent animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Memuat data permintaan jasa untuk prefill...</p>
      </div>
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
