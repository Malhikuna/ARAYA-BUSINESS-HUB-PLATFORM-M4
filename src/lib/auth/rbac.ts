import type { JwtPayload, Role } from './types';

interface RouteRule {
  pattern: RegExp;
  allowedRoles: Array<Role | string>;
}

interface PermissionRule {
  pattern: RegExp;
  methods?: string[];
  anyOf: string[];
}

// Pola rute publik yang tidak memerlukan otentikasi Bearer JWT
const PUBLIC_ROUTE_PATTERNS: RegExp[] = [
  /^\/api\/(?:m4\/)?v1\/auth\/login$/,
  /^\/api\/(?:m4\/)?v1\/track\/.*/, // Pelacakan & pembayaran publik via kode lacak 8 digit (PRD v4.2, tanpa login Customer)
  /^\/api\/(?:m4\/)?v1\/webhooks\/.*/, // Webhook Midtrans diverifikasi via signature HMAC/SHA-512
  /^\/api\/(?:m4\/)?v1\/health$/,
  /^\/api\/(?:m4\/)?v1\/openapi(?:\.json)?$/,
  /^\/api\/(?:m4\/)?v1\/docs$/,
  /^\/docs$/,
  /^\/api-docs$/,
];

// Pemetaan 15 permission m4.* resmi dari JWT Modul 1 v1.1.0 ke rute API M4
const ROUTE_PERMISSION_RULES: PermissionRule[] = [
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations\/[^/]+\/approve$/, methods: ['POST'], anyOf: ['m4.quotations.approve', 'm4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations\/[^/]+\/send-whatsapp$/, methods: ['POST'], anyOf: ['m4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations\/[^/]+\/status$/, methods: ['PATCH', 'POST'], anyOf: ['m4.quotations.approve', 'm4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations\/[^/]+\/convert$/, methods: ['POST'], anyOf: ['m4.invoices.manage', 'm4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.quotations.read', 'm4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations(?:\/.*)?$/, methods: ['POST', 'PUT', 'PATCH', 'DELETE'], anyOf: ['m4.quotations.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/invoices\/[^/]+\/payments(?:\/.*)?$/, methods: ['POST', 'PATCH'], anyOf: ['m4.payments.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/invoices(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.invoices.read', 'm4.invoices.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/invoices(?:\/.*)?$/, methods: ['POST', 'PUT', 'PATCH', 'DELETE'], anyOf: ['m4.invoices.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/orders(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.orders.read', 'm4.orders.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/orders(?:\/.*)?$/, methods: ['POST'], anyOf: ['m4.orders.create', 'm4.orders.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/orders(?:\/.*)?$/, methods: ['PUT', 'PATCH', 'DELETE'], anyOf: ['m4.orders.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/products(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.products.read', 'm4.products.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/products(?:\/.*)?$/, methods: ['POST', 'PUT', 'PATCH', 'DELETE'], anyOf: ['m4.products.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/customers(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.customers.read', 'm4.customers.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/customers(?:\/.*)?$/, methods: ['POST', 'PUT', 'PATCH', 'DELETE'], anyOf: ['m4.customers.manage'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/dashboard-summary(?:\/.*)?$/, methods: ['GET'], anyOf: ['m4.reports.read'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/tax-rates(?:\/.*)?$/, methods: ['POST', 'PUT', 'PATCH', 'DELETE'], anyOf: ['m4.taxes.manage'] },
];

// Matriks otorisasi berbasis peran (RBAC) per rute API (mendukung prefix /api/m4/v1 dan /api/v1)
// BR-03 & PRD v4.2: Customer tidak login di M4; Admin diblokir (403) pada seluruh endpoint transaksi.
const ROUTE_RBAC_RULES: RouteRule[] = [
  // Order & status order khusus Partner pemilik (M5 checkout memakai X-Service-Key)
  { pattern: /^\/api\/(?:m4\/)?v1\/orders(?:\/.*)?$/, allowedRoles: ['Partner', 'partner'] },

  // Master produk (K-05) dapat diakses oleh Admin dan Partner (GET publik ditangani di PUBLIC_GET_ROUTE_PATTERNS)
  { pattern: /^\/api\/(?:m4\/)?v1\/products(?:\/.*)?$/, allowedRoles: ['Admin', 'admin', 'Partner', 'partner'] },

  // Master pelanggan dapat diakses oleh Admin dan Partner
  { pattern: /^\/api\/(?:m4\/)?v1\/customers(?:\/.*)?$/, allowedRoles: ['Admin', 'admin', 'Partner', 'partner'] },

  // Ringkasan untuk dashboard Modul 2 (Kontrak K-03)
  { pattern: /^\/api\/(?:m4\/)?v1\/dashboard-summary(?:\/.*)?$/, allowedRoles: ['Admin', 'admin', 'Partner', 'partner', 'manajer'] },

  // Seluruh endpoint quotation (termasuk /approve, /send-whatsapp, /status, /convert, /pdf) khusus Partner Jasa
  { pattern: /^\/api\/(?:m4\/)?v1\/quotations(?:\/.*)?$/, allowedRoles: ['Partner', 'partner'] },

  // Permintaan jasa (M4-US3): GET khusus Partner Jasa; POST dari M5 memakai X-Service-Key
  { pattern: /^\/api\/(?:m4\/)?v1\/service-requests(?:\/.*)?$/, allowedRoles: ['Partner', 'partner'] },

  // Konfigurasi sistem dan tarif pajak khusus Admin
  { pattern: /^\/api\/(?:m4\/)?v1\/admin(?:\/.*)?$/, allowedRoles: ['Admin', 'admin'] },
  { pattern: /^\/api\/(?:m4\/)?v1\/tax-rates(?:\/.*)?$/, allowedRoles: ['Admin', 'admin'] },

  // Seluruh endpoint invoice (/invoices, /[id], /[id]/send, /[id]/payments) khusus Partner pemilik
  { pattern: /^\/api\/(?:m4\/)?v1\/invoices(?:\/.*)?$/, allowedRoles: ['Partner', 'partner'] },

  // Checkout produk khusus dipanggil dari Modul 5 via X-Service-Key (JWT langsung ditolak 403)
  { pattern: /^\/api\/(?:m4\/)?v1\/checkout(?:\/.*)?$/, allowedRoles: [] },
];

// Pola rute publik khusus method GET (misal: katalog produk untuk etalase Modul 5)
const PUBLIC_GET_ROUTE_PATTERNS: RegExp[] = [
  /^\/api\/(?:m4\/)?v1\/products(?:\/(?!bulk$)[^/]+)?$/,
];

/**
 * Cek apakah rute API bersifat publik (tanpa bearer JWT)
 */
export function isPublicPath(pathname: string, method: string = 'GET'): boolean {
  const upperMethod = method.toUpperCase();
  if (upperMethod === 'OPTIONS') {
    return true;
  }
  if (PUBLIC_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return true;
  }
  if (upperMethod === 'GET' && PUBLIC_GET_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname))) {
    return true;
  }
  return false;
}

/**
 * Dapatkan daftar peran yang diizinkan untuk suatu path rute
 * Mengembalikan null jika rute cukup memerlukan user yang terotentikasi (semua peran)
 */
export function getAllowedRolesForPath(pathname: string): Array<Role | string> | null {
  for (const rule of ROUTE_RBAC_RULES) {
    if (rule.pattern.test(pathname)) {
      return rule.allowedRoles;
    }
  }
  return null;
}

/**
 * Normalisasi kode role dari Modul 1 (misal 'administrator' / 'super_admin' -> 'admin')
 */
function normalizeRoleCode(role: string): string {
  const lower = role.toLowerCase();
  if (lower === 'administrator' || lower === 'super_admin') {
    return 'admin';
  }
  return lower;
}

/**
 * Validasi apakah role pengguna memiliki izin pada daftar role yang diperbolehkan
 */
export function isRoleAuthorized(userRole: Role | string, allowedRoles: Array<Role | string> | null): boolean {
  if (!allowedRoles) {
    return true; // Tidak ada restriksi khusus peran, cukup terautentikasi
  }
  const normalizedUserRole = normalizeRoleCode(String(userRole));
  return allowedRoles.some((r) => normalizeRoleCode(String(r)) === normalizedUserRole);
}

/**
 * Dapatkan daftar permission m4.* (salah satu wajib dimiliki) untuk path & method tertentu.
 */
export function getRequiredPermissionsForPath(pathname: string, method: string): string[] | null {
  const upperMethod = method.toUpperCase();
  for (const rule of ROUTE_PERMISSION_RULES) {
    if (rule.pattern.test(pathname) && (!rule.methods || rule.methods.includes(upperMethod))) {
      return rule.anyOf;
    }
  }
  return null;
}

/**
 * Validasi permission m4.* dari JWT Modul 1 (bypass untuk super admin pada rute yang lolos RBAC; fallback ke role jika token tanpa klaim permissions).
 */
export function isPermissionAuthorized(
  payload: Pick<JwtPayload, 'is_super_admin' | 'permissions'> & { role?: Role | string },
  pathname: string,
  method: string
): boolean {
  if (payload.is_super_admin === true) return true;
  if (!Array.isArray(payload.permissions)) return true;

  const required = getRequiredPermissionsForPath(pathname, method);
  if (!required || required.length === 0) return true;

  const owned = new Set(payload.permissions.map((p) => String(p).trim().toLowerCase()));
  return required.some((perm) => owned.has(perm.toLowerCase()));
}
