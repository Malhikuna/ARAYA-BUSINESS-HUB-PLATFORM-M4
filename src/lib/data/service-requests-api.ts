import { PermintaanItem } from "@/types/permintaan";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";
import { getAuthSessionToken } from "@/lib/auth/auth-session";
import { fetchAllPaginatedPages } from "@/lib/pagination-helpers";
import {
  DbServiceRequestRow,
  DbServiceRequestQuotation,
  LocalQuotationLink,
  SubmitM5ServiceRequestInput,
  SubmitM5ServiceRequestResult,
  applyLocalQuotationOverlayToRequests,
  buildCreateQuotationHref,
  formatPermintaanDateTimeWib,
  getLocalActiveAddedQuotations,
  isServiceRequestApiId,
  isUuid,
  mapDbServiceRequestToPermintaan,
  mergeServiceRequestsWithLocal,
  resolveLinkedQuotationLink,
  resolvePermintaanProgress,
} from "@/lib/data/service-requests-mappers";

export {
  applyLocalQuotationOverlayToRequests,
  buildCreateQuotationHref,
  formatPermintaanDateTimeWib,
  getLocalActiveAddedQuotations,
  isServiceRequestApiId,
  isUuid,
  mapDbServiceRequestToPermintaan,
  mergeServiceRequestsWithLocal,
  resolveLinkedQuotationLink,
  resolvePermintaanProgress,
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
  if (options?.storedToken === undefined && typeof window !== "undefined") {
    return resolveClientBearerHeader({ allowMockFallback: options?.allowMockFallback });
  }
  let token = options?.storedToken;
  if (token === undefined && typeof window !== "undefined") {
    token = getAuthSessionToken();
  }
  if (token && token.trim()) return `Bearer ${token.trim()}`;
  const allowMock = options?.allowMockFallback ?? isMockAuthAllowedByEnv();
  if (!allowMock) return undefined;
  if (typeof window !== "undefined") {
    return resolveClientBearerHeader({ allowMockFallback: allowMock, storedToken: token ?? null });
  }
  return `Bearer ${fallbackToken}`;
}

export async function fetchServiceRequestsFromApi(
  fetchImpl: typeof fetch = fetch
): Promise<FetchServiceRequestsResult> {
  if (typeof window === "undefined" && fetchImpl === fetch) {
    return { ok: true, items: [] };
  }
  const authHeader = resolveBearerHeader("mock-partner-token");
  try {
    const result = await fetchAllPaginatedPages<DbServiceRequestRow>({
      baseUrl: "/api/m4/v1/service-requests",
      headers: authHeader ? { Authorization: authHeader } : undefined,
      fetchImpl,
      fallbackError: "Format respons API permintaan jasa tidak valid.",
    });
    if (!result.ok) {
      const apiMsg =
        result.json &&
        typeof result.json === "object" &&
        "error" in result.json &&
        typeof (result.json as { error?: { message?: unknown } }).error?.message === "string"
          ? (result.json as { error: { message: string } }).error.message
          : result.status === 401
          ? "Sesi autentikasi tidak valid atau telah berakhir. Silakan login ulang."
          : result.status === 403
          ? "Anda tidak memiliki izin untuk memuat daftar permintaan jasa."
          : result.status === 200
          ? "Format respons API permintaan jasa tidak valid."
          : `Gagal memuat daftar permintaan jasa (HTTP ${result.status}).`;
      return { ok: false, status: result.status, message: apiMsg };
    }
    return {
      ok: true,
      items: result.rows.map(mapDbServiceRequestToPermintaan),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Tidak dapat terhubung ke server API permintaan jasa.",
    };
  }
}

export type FetchServiceRequestDetailResult =
  | { ok: true; item: PermintaanItem }
  | { ok: false; status: number; message: string };

export async function fetchServiceRequestDetailResultApi(
  id: string,
  fetchImpl: typeof fetch = fetch
): Promise<FetchServiceRequestDetailResult> {
  if ((typeof window === "undefined" && fetchImpl === fetch) || !isServiceRequestApiId(id)) {
    return { ok: false, status: 404, message: "Data permintaan jasa tidak ditemukan." };
  }
  const authHeader = resolveBearerHeader("mock-partner-token");
  try {
    const res = await fetchImpl(`/api/m4/v1/service-requests/${encodeURIComponent(id)}`, {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json.data) {
      return { ok: true, item: mapDbServiceRequestToPermintaan(json.data as DbServiceRequestRow) };
    }
    const apiMsg =
      typeof json?.error?.message === "string" && json.error.message.trim()
        ? json.error.message.trim()
        : res.status === 403
        ? "Anda tidak memiliki izin untuk mengakses permintaan jasa milik partner lain."
        : "Data permintaan jasa tidak ditemukan.";
    return { ok: false, status: res.status, message: apiMsg };
  } catch {
    return { ok: false, status: 0, message: "Tidak dapat terhubung ke server permintaan jasa." };
  }
}

export async function fetchServiceRequestByIdFromApi(id: string): Promise<PermintaanItem | null> {
  const result = await fetchServiceRequestDetailResultApi(id);
  return result.ok ? result.item : null;
}

/**
 * Mengirim simulasi permintaan jasa dari Form M5 ke POST /api/m4/v1/service-requests (Kontrak K-06).
 */
export async function submitM5ServiceRequest(
  input: SubmitM5ServiceRequestInput
): Promise<SubmitM5ServiceRequestResult> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Service-Key": input.serviceKey?.trim() || "araya-m4-service-key-2026",
  };

  try {
    const cleanEmail = input.customer_email?.trim() || undefined;
    const cleanServiceId = input.product_service_id?.trim() || undefined;
    const cleanMessage = input.description?.trim() || undefined;
    const res = await fetch("/api/m4/v1/service-requests", {
      method: "POST",
      headers,
      body: JSON.stringify({
        partner_id: input.partner_id.trim(),
        product_service_id: cleanServiceId,
        customer_name: input.customer_name.trim(),
        customer_email: cleanEmail,
        phone: input.customer_phone.trim(),
        title: input.title.trim(),
        message: cleanMessage,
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
