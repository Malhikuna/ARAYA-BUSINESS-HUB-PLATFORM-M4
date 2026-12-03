import { PermintaanItem } from "@/types/permintaan";
import {
  DbServiceRequestRow,
  DbServiceRequestQuotation,
  LocalQuotationLink,
  SubmitM5ServiceRequestInput,
  SubmitM5ServiceRequestResult,
  applyLocalQuotationOverlayToRequests,
  buildCreateQuotationHref,
  getLocalActiveAddedQuotations,
  isUuid,
  mapDbServiceRequestToPermintaan,
  mergeServiceRequestsWithLocal,
  resolveLinkedQuotationLink,
} from "@/lib/data/service-requests-mappers";

export {
  applyLocalQuotationOverlayToRequests,
  buildCreateQuotationHref,
  getLocalActiveAddedQuotations,
  isUuid,
  mapDbServiceRequestToPermintaan,
  mergeServiceRequestsWithLocal,
  resolveLinkedQuotationLink,
  type DbServiceRequestQuotation,
  type DbServiceRequestRow,
  type LocalQuotationLink,
  type SubmitM5ServiceRequestInput,
  type SubmitM5ServiceRequestResult,
};

export type FetchServiceRequestsResult =
  | { ok: true; items: PermintaanItem[] }
  | { ok: false; status: number; message: string };

export interface ResolveBearerOptions {
  allowMockFallback?: boolean;
  storedToken?: string | null;
}

function isMockAuthAllowedByEnv(): boolean {
  return (
    process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

/**
 * Menyusun header Authorization Bearer: memakai token login asli jika tersedia,
 * dan hanya mengizinkan fallback mock token di mode dev/lokal (bukan production).
 */
export function resolveBearerHeader(
  fallbackToken: string,
  options?: ResolveBearerOptions
): string | undefined {
  let token = options?.storedToken;
  if (token === undefined && typeof window !== "undefined") {
    try {
      token = localStorage.getItem("araya_access_token");
    } catch {
      token = null;
    }
  }
  if (token && token.trim()) return `Bearer ${token.trim()}`;
  const allowMock = options?.allowMockFallback ?? isMockAuthAllowedByEnv();
  return allowMock ? `Bearer ${fallbackToken}` : undefined;
}

export async function fetchServiceRequestsFromApi(
  fetchImpl: typeof fetch = fetch
): Promise<FetchServiceRequestsResult> {
  if (typeof window === "undefined" && fetchImpl === fetch) {
    return { ok: true, items: [] };
  }
  const authHeader = resolveBearerHeader("mock-partner-token");
  try {
    const res = await fetchImpl("/api/m4/v1/service-requests?limit=100", {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiMsg =
        json?.error && typeof json.error === "object" && typeof json.error.message === "string"
          ? json.error.message
          : res.status === 401
          ? "Sesi autentikasi tidak valid atau telah berakhir. Silakan login ulang."
          : res.status === 403
          ? "Anda tidak memiliki izin untuk memuat daftar permintaan jasa."
          : `Gagal memuat daftar permintaan jasa (HTTP ${res.status}).`;
      return { ok: false, status: res.status, message: apiMsg };
    }
    if (!json?.success || !Array.isArray(json.data)) {
      return {
        ok: false,
        status: res.status,
        message: "Format respons API permintaan jasa tidak valid.",
      };
    }
    return {
      ok: true,
      items: (json.data as DbServiceRequestRow[]).map(mapDbServiceRequestToPermintaan),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server API permintaan jasa.",
    };
  }
}

export async function fetchServiceRequestByIdFromApi(id: string): Promise<PermintaanItem | null> {
  if (typeof window === "undefined" || !isUuid(id)) return null;
  const authHeader = resolveBearerHeader("mock-partner-token");
  try {
    const res = await fetch(`/api/m4/v1/service-requests/${encodeURIComponent(id)}`, {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json.data) return null;
    return mapDbServiceRequestToPermintaan(json.data as DbServiceRequestRow);
  } catch {
    return null;
  }
}

/**
 * Mengirim simulasi permintaan jasa dari Form M5 ke POST /api/m4/v1/service-requests.
 */
export async function submitM5ServiceRequest(
  input: SubmitM5ServiceRequestInput
): Promise<SubmitM5ServiceRequestResult> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Service-Key": input.serviceKey?.trim() || "araya-m4-service-key-2026",
  };

  try {
    const res = await fetch("/api/m4/v1/service-requests", {
      method: "POST",
      headers,
      body: JSON.stringify({
        partner_id: input.partner_id.trim(),
        customer_name: input.customer_name.trim(),
        customer_email: input.customer_email.trim(),
        customer_phone: input.customer_phone.trim(),
        title: input.title.trim(),
        description: input.description?.trim() || undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.success || !json.data) {
      const errObj = json?.error && typeof json.error === "object" ? json.error : {};
      return {
        ok: false,
        status: res.status,
        code: String(errObj.code || "REQUEST_FAILED"),
        message: String(errObj.message || "Gagal mengirim permintaan jasa."),
        fields: errObj.fields && typeof errObj.fields === "object" ? errObj.fields : null,
      };
    }
    const raw = json.data as DbServiceRequestRow;
    return {
      ok: true,
      status: res.status,
      item: mapDbServiceRequestToPermintaan(raw),
      raw,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "Tidak dapat terhubung ke endpoint POST /api/m4/v1/service-requests.",
      fields: null,
    };
  }
}
