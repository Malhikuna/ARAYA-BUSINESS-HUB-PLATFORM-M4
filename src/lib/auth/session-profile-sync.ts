import {
  extractTokenFromAuthSessionValue,
  getAuthSessionToken,
  isMockAuthToken,
} from "@/lib/auth/auth-session";
import { normalizeTipeUsaha, type StoredAuthSession } from "@/lib/auth/navigation-access";
import { partnerService } from "@/lib/services/partner-directory";

export const AUTH_SESSION_STORAGE_KEY = "araya_auth_session";
export const PARTNER_TIPE_USAHA_STORAGE_KEY = "araya_partner_tipe_usaha";

export type SessionProfileStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function decodeBase64UrlToUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    if (typeof atob === "function") {
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(padded, "base64").toString("utf8");
  } catch {
    return null;
  }
}

function normalizePartnerId(raw: unknown): string | null {
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  return null;
}

function buildSessionFromClaims(
  claims: Record<string, unknown>,
  fallbackTipeUsaha?: string | null
): StoredAuthSession | null {
  const rawRole = typeof claims.role === "string" ? claims.role.trim() : "";
  const isSuperAdmin = claims.is_super_admin === true;
  const role = rawRole || (isSuperAdmin ? "admin" : "");
  if (!role) return null;

  const partnerId = normalizePartnerId(claims.partner_id);
  const directTipe = normalizeTipeUsaha(claims.tipe_usaha ?? fallbackTipeUsaha);
  const matchedPartner = partnerId ? partnerService.findVerifiedById(partnerId) : undefined;
  const tipeUsaha =
    directTipe ??
    (matchedPartner ? (matchedPartner.tipe_usaha === "SERVICE" ? "jasa" : "produk") : null);
  const name = typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : undefined;

  return {
    role,
    tipe_usaha: tipeUsaha,
    partner_id: partnerId,
    ...(name ? { name } : {}),
  };
}

/**
 * Men-decode payload segmen ke-2 JWT menjadi StoredAuthSession (fail-open untuk mock/token rusak).
 */
export function decodeJwtSessionPayload(token: string | null | undefined): StoredAuthSession | null {
  const clean = extractTokenFromAuthSessionValue(token);
  if (!clean || isMockAuthToken(clean)) return null;
  const parts = clean.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  const decodedText = decodeBase64UrlToUtf8(parts[1]);
  if (!decodedText) return null;
  try {
    const parsed: unknown = JSON.parse(decodedText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return buildSessionFromClaims(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}

function dispatchAuthSessionChange(): void {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event("araya-auth-session-change"));
    } catch {
      /* ignore */
    }
  }
}

/**
 * Membersihkan cache profil sesi FE (`araya_auth_session` & `araya_partner_tipe_usaha`)
 * saat pengguna logout atau server mengembalikan HTTP 401.
 */
export function clearStoredSessionProfile(
  storage?: Pick<Storage, "getItem" | "removeItem">
): boolean {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return false;

  let changed = false;
  try {
    if (target.getItem(AUTH_SESSION_STORAGE_KEY) !== null) {
      target.removeItem(AUTH_SESSION_STORAGE_KEY);
      changed = true;
    }
    if (target.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY) !== null) {
      target.removeItem(PARTNER_TIPE_USAHA_STORAGE_KEY);
      changed = true;
    }
  } catch {
    /* ignore storage errors */
  }

  if (changed) dispatchAuthSessionChange();
  return changed;
}

function persistStoredSession(session: StoredAuthSession, storage?: SessionProfileStorage): void {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return;

  const serialized = JSON.stringify(session);
  const tipeUsaha = normalizeTipeUsaha(session.tipe_usaha);
  let changed = false;

  try {
    if (target.getItem(AUTH_SESSION_STORAGE_KEY) !== serialized) {
      target.setItem(AUTH_SESSION_STORAGE_KEY, serialized);
      changed = true;
    }
    if (tipeUsaha) {
      if (target.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY) !== tipeUsaha) {
        target.setItem(PARTNER_TIPE_USAHA_STORAGE_KEY, tipeUsaha);
        changed = true;
      }
    } else if (target.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY) !== null) {
      target.removeItem(PARTNER_TIPE_USAHA_STORAGE_KEY);
      changed = true;
    }
  } catch {
    /* ignore storage errors */
  }

  if (changed) dispatchAuthSessionChange();
}

/**
 * Menyinkronkan localStorage.araya_auth_session & araya_partner_tipe_usaha dari JWT aktif.
 * Bila token kosong (logout), profil sesi lama dibersihkan; bila token non-JWT, tetap fail-open.
 */
export function syncStoredSessionFromToken(options?: {
  token?: string | null;
  storage?: SessionProfileStorage;
}): StoredAuthSession | null {
  const rawToken = options?.token !== undefined ? options.token : getAuthSessionToken();
  const cleanToken = extractTokenFromAuthSessionValue(rawToken);
  if (!cleanToken) {
    clearStoredSessionProfile(options?.storage);
    return null;
  }
  const decoded = decodeJwtSessionPayload(cleanToken);
  if (!decoded) return null;
  persistStoredSession(decoded, options?.storage);
  return decoded;
}

/**
 * Mengambil profil sesi terbaru dari GET /api/m4/v1/auth/me untuk mode non-dev/production.
 * Bila token kosong atau endpoint mengembalikan 401, profil sesi lama di storage dibersihkan.
 */
export async function hydrateSessionFromAuthMe(
  fetchImpl: typeof fetch = fetch,
  options?: { token?: string | null; storage?: SessionProfileStorage }
): Promise<StoredAuthSession | null> {
  const rawToken = options?.token !== undefined ? options.token : getAuthSessionToken();
  const token = extractTokenFromAuthSessionValue(rawToken);
  if (!token) {
    clearStoredSessionProfile(options?.storage);
    return null;
  }
  if (isMockAuthToken(token)) return null;
  const jwtSession = decodeJwtSessionPayload(token);

  try {
    const res = await fetchImpl("/api/m4/v1/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 401) {
      clearStoredSessionProfile(options?.storage);
      return null;
    }
    if (!res.ok) return jwtSession;
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: Record<string, unknown>;
    } | null;
    if (!json?.success || !json.data || typeof json.data !== "object") return jwtSession;

    const merged = buildSessionFromClaims(json.data, jwtSession?.tipe_usaha ?? null);
    if (!merged) return jwtSession;
    persistStoredSession(merged, options?.storage);
    return merged;
  } catch {
    return jwtSession;
  }
}
