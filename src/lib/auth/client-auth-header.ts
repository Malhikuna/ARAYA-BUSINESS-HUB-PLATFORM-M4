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

/**
 * Menyusun header Authorization Bearer sesuai sesi JWT asli (`araya_access_token`)
 * atau preset token role dev aktif (Partner Produk, Partner Jasa, Admin Penjualan).
 * Tidak pernah fallback ke token mock di production.
 */
export function resolveClientBearerHeader(
  options?: ResolveClientAuthOptions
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

  const allowMock = options?.allowMockFallback ?? isMockClientAuthAllowed();
  if (!allowMock) return undefined;

  let role = options?.activeRole;
  if (!role && typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("araya_dev_active_role");
      if (stored === "ADMIN" || stored === "PARTNER_PRODUCT" || stored === "PARTNER_SERVICE") {
        role = stored;
      }
    } catch {
      role = undefined;
    }
  }

  if (role === "PARTNER_PRODUCT") return "Bearer mock-partner-product-token";
  if (role === "PARTNER_SERVICE") return "Bearer mock-partner-token";
  return "Bearer mock-admin-token";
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
