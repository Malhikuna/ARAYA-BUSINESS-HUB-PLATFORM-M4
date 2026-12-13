"use client";

import { useEffect, useSyncExternalStore } from "react";
import { buildClientAuthHeaders } from "@/lib/auth/client-auth-header";
import {
  partnerService,
  type VerifiedPartnerRecord,
  type VerifiedPartnerTipeUsaha,
} from "@/lib/services/partner-directory";

let hasFetchedVerifiedPartners = false;
let inFlightSync: Promise<void> | null = null;

async function syncVerifiedPartnersFromApi(): Promise<void> {
  if (typeof window === "undefined" || hasFetchedVerifiedPartners) return;
  if (inFlightSync) return inFlightSync;

  inFlightSync = fetch("/api/m4/v1/partners/verified", {
    headers: buildClientAuthHeaders(false),
    cache: "no-store",
  })
    .then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: VerifiedPartnerRecord[];
      } | null;
      if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
        hasFetchedVerifiedPartners = true;
        partnerService.setVerifiedRecords(json.data);
      }
    })
    .catch(() => undefined)
    .finally(() => {
      inFlightSync = null;
    });

  return inFlightSync;
}

const getServerPartnersSnapshot = (): readonly VerifiedPartnerRecord[] =>
  partnerService.getSnapshot();

/**
 * Hook satu pintu untuk menyinkronkan cache partnerService dari DB partner_profiles / M3 di FE.
 */
export function useVerifiedPartners(tipeFilter?: VerifiedPartnerTipeUsaha): VerifiedPartnerRecord[] {
  const snapshot = useSyncExternalStore(
    partnerService.subscribe,
    partnerService.getSnapshot,
    getServerPartnersSnapshot
  );

  useEffect(() => {
    void syncVerifiedPartnersFromApi();
  }, []);

  return tipeFilter ? snapshot.filter((p) => p.tipe_usaha === tipeFilter) : [...snapshot];
}
