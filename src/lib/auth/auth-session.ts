export const DEFAULT_M3_PARTNER_GUARD_SCRIPT_URL =
  "https://araya-business-hub-m3.vercel.app/static/partners/guard.js";

export const M3_PARTNER_GUARD_SCRIPT_URL =
  process.env.NEXT_PUBLIC_M3_GUARD_SCRIPT_URL?.trim() ||
  DEFAULT_M3_PARTNER_GUARD_SCRIPT_URL;

export const AUTH_SESSION_TOKEN_KEY = "auth_session";
export const AUTH_SESSION_COOKIE_NAME = "auth_session";
export const LEGACY_ACCESS_TOKEN_KEY = "araya_access_token";

const DEFAULT_AUTH_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;

export interface AuthSessionReadOptions {
  storage?: Pick<Storage, "getItem">;
  cookieString?: string;
}

export interface AuthSessionWriteOptions {
  maxAgeSeconds?: number;
  storage?: Pick<Storage, "setItem">;
  writeCookie?: (cookieHeaderValue: string) => void;
  isSecure?: boolean;
}

export interface AuthSessionClearOptions {
  storage?: Pick<Storage, "removeItem">;
  writeCookie?: (cookieHeaderValue: string) => void;
  isSecure?: boolean;
}

export interface AuthSessionEnsureOptions {
  storage?: Pick<Storage, "getItem" | "setItem">;
  cookieString?: string;
  writeCookie?: (cookieHeaderValue: string) => void;
  isSecure?: boolean;
  maxAgeSeconds?: number;
}

export function isMockAuthToken(token: string): boolean {
  return token.trim().toLowerCase().startsWith("mock-");
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripBearerPrefix(value: string): string {
  const trimmed = value.trim();
  return /^Bearer\s+/i.test(trimmed) ? trimmed.replace(/^Bearer\s+/i, "").trim() : trimmed;
}

/**
 * Mengekstrak JWT bersih dari nilai raw auth_session (mentah, URL-encoded, Bearer, atau JSON { access_token | token }).
 */
export function extractTokenFromAuthSessionValue(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const decoded = stripBearerPrefix(safeDecodeURIComponent(raw));
  if (!decoded) return null;

  if (decoded.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(decoded);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const candidate =
          typeof record.access_token === "string"
            ? record.access_token
            : typeof record.token === "string"
            ? record.token
            : null;
        if (candidate) {
          const clean = stripBearerPrefix(candidate);
          return clean || null;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  return decoded;
}

export function readAuthSessionCookie(cookieString?: string): string | null {
  const source =
    cookieString !== undefined
      ? cookieString
      : typeof document !== "undefined"
      ? document.cookie
      : "";
  if (!source) return null;

  for (const part of source.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key !== AUTH_SESSION_COOKIE_NAME) continue;
    return extractTokenFromAuthSessionValue(part.slice(eqIndex + 1));
  }
  return null;
}

function safeStorageGet(
  storage: Pick<Storage, "getItem"> | undefined,
  key: string
): string | null {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return null;
  try {
    return target.getItem(key);
  } catch {
    return null;
  }
}

function defaultWriteCookie(cookieHeaderValue: string): void {
  if (typeof document !== "undefined") {
    document.cookie = cookieHeaderValue;
  }
}

function isBrowserHttps(): boolean {
  return typeof window !== "undefined" && window.location?.protocol === "https:";
}

/**
 * Membaca token sesi M1 secara fail-open dari localStorage.auth_session, cookie auth_session,
 * lalu fallback kompatibilitas localStorage.araya_access_token.
 */
export function getAuthSessionToken(options?: AuthSessionReadOptions): string | null {
  const fromAuthStorage = extractTokenFromAuthSessionValue(
    safeStorageGet(options?.storage, AUTH_SESSION_TOKEN_KEY)
  );
  if (fromAuthStorage) return fromAuthStorage;

  const fromCookie = readAuthSessionCookie(options?.cookieString);
  if (fromCookie) return fromCookie;

  return extractTokenFromAuthSessionValue(
    safeStorageGet(options?.storage, LEGACY_ACCESS_TOKEN_KEY)
  );
}

/**
 * Menyinkronkan token login M1 asli ke localStorage (auth_session & araya_access_token)
 * serta cookie non-HttpOnly auth_session agar dapat dibaca guard.js M3 di browser.
 */
export function syncAuthSessionToken(
  token: string,
  options?: AuthSessionWriteOptions
): boolean {
  const clean = extractTokenFromAuthSessionValue(token);
  if (!clean || isMockAuthToken(clean)) return false;

  const targetStorage =
    options?.storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (targetStorage) {
    try {
      targetStorage.setItem(AUTH_SESSION_TOKEN_KEY, clean);
      targetStorage.setItem(LEGACY_ACCESS_TOKEN_KEY, clean);
    } catch {
      /* ignore storage quota/privacy errors */
    }
  }

  const maxAge =
    typeof options?.maxAgeSeconds === "number" && Number.isFinite(options.maxAgeSeconds)
      ? Math.max(0, Math.floor(options.maxAgeSeconds))
      : DEFAULT_AUTH_COOKIE_MAX_AGE_SECONDS;
  const secureFlag = (options?.isSecure ?? isBrowserHttps()) ? "; Secure" : "";
  const cookieWriter = options?.writeCookie ?? defaultWriteCookie;
  try {
    cookieWriter(
      `${AUTH_SESSION_COOKIE_NAME}=${encodeURIComponent(clean)}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secureFlag}`
    );
  } catch {
    /* ignore cookie write errors */
  }

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event("araya-auth-session-change"));
    } catch {
      /* ignore */
    }
  }
  return true;
}

export function clearAuthSessionToken(options?: AuthSessionClearOptions): void {
  const targetStorage =
    options?.storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (targetStorage) {
    try {
      targetStorage.removeItem(AUTH_SESSION_TOKEN_KEY);
      targetStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
      targetStorage.removeItem("araya_auth_session");
      targetStorage.removeItem("araya_partner_tipe_usaha");
    } catch {
      /* ignore */
    }
  }

  const secureFlag = (options?.isSecure ?? isBrowserHttps()) ? "; Secure" : "";
  const cookieWriter = options?.writeCookie ?? defaultWriteCookie;
  try {
    cookieWriter(
      `${AUTH_SESSION_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0${secureFlag}`
    );
  } catch {
    /* ignore */
  }

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event("araya-auth-session-change"));
    } catch {
      /* ignore */
    }
  }
}

/**
 * Memastikan token login M1 asli yang sudah ada di salah satu media tersinkron lengkap
 * ke localStorage.auth_session, cookie auth_session, dan localStorage.araya_access_token.
 */
export function ensureAuthSessionSynced(options?: AuthSessionEnsureOptions): string | null {
  const fromAuthStorage = extractTokenFromAuthSessionValue(
    safeStorageGet(options?.storage, AUTH_SESSION_TOKEN_KEY)
  );
  const fromCookie = readAuthSessionCookie(options?.cookieString);
  const fromLegacyStorage = extractTokenFromAuthSessionValue(
    safeStorageGet(options?.storage, LEGACY_ACCESS_TOKEN_KEY)
  );

  const resolved = fromAuthStorage || fromCookie || fromLegacyStorage;
  if (!resolved || isMockAuthToken(resolved)) return null;

  const isUniform =
    fromAuthStorage === resolved &&
    fromCookie === resolved &&
    fromLegacyStorage === resolved;
  if (!isUniform) {
    syncAuthSessionToken(resolved, {
      storage: options?.storage,
      writeCookie: options?.writeCookie,
      isSecure: options?.isSecure,
      maxAgeSeconds: options?.maxAgeSeconds,
    });
  }
  return resolved;
}
