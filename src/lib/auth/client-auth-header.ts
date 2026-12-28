import { getAuthSessionToken } from "./auth-session";

export type ClientAuthRole = "ADMIN" | "PARTNER_PRODUCT" | "PARTNER_SERVICE";

export interface ResolveClientAuthOptions {
  activeRole?: ClientAuthRole;
  allowMockFallback?: boolean;
  storedToken?: string | null;
}

function isMockClientAuthAllowed(): boolean {
  return (
    process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

function isDevRoleSwitcherEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true";
}

function readStoredDevRoleFromBrowser(): ClientAuthRole | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const stored = localStorage.getItem("araya_dev_active_role");
    if (stored === "ADMIN" || stored === "PARTNER_PRODUCT" || stored === "PARTNER_SERVICE") {
      return stored;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function roleToMockBearerHeader(role?: ClientAuthRole): string {
  if (role === "PARTNER_PRODUCT") return "Bearer mock-partner-product-token";
  if (role === "PARTNER_SERVICE") return "Bearer mock-partner-token";
  return "Bearer mock-admin-token";
}

/**
 * Menyusun header Authorization Bearer sesuai sesi JWT asli (`auth_session` / `araya_access_token`)
 * atau preset token role dev aktif (Partner Produk, Partner Jasa, Admin Penjualan).
 * Di mode role switcher dev, role aktif diprioritaskan agar tidak tertimpa token browser lama.
 * Tidak pernah fallback ke token mock di production.
 */
export function resolveClientBearerHeader(
  options?: ResolveClientAuthOptions
): string | undefined {
  if (
    options?.storedToken === undefined &&
    typeof window !== "undefined" &&
    isDevRoleSwitcherEnabled() &&
    options?.allowMockFallback !== false
  ) {
    const devRole = options?.activeRole ?? readStoredDevRoleFromBrowser();
    if (devRole) return roleToMockBearerHeader(devRole);
  }

  let token = options?.storedToken;
  if (token === undefined && typeof window !== "undefined") {
    token = getAuthSessionToken();
  }
  if (token && token.trim()) return `Bearer ${token.trim()}`;

  const allowMock = options?.allowMockFallback ?? isMockClientAuthAllowed();
  if (!allowMock) return undefined;

  const role = options?.activeRole ?? readStoredDevRoleFromBrowser();
  return roleToMockBearerHeader(role);
}

export function buildClientAuthHeaders(
  json = false,
  options?: ResolveClientAuthOptions
): Record<string, string> {
  const auth = resolveClientBearerHeader(options);
  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(auth ? { Authorization: auth } : {}),
  };
}
