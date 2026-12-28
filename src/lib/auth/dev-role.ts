"use client";

import { useSyncExternalStore } from "react";
import { BusinessMode } from "@/types/product";
import {
  AppUserRole,
  PartnerTipeUsaha,
  StoredAuthSession,
  normalizeTipeUsaha,
  resolveEffectiveRole,
  resolveRoleFromAuthSession,
} from "@/lib/auth/navigation-access";
import { getAuthSessionToken } from "@/lib/auth/auth-session";
import {
  AUTH_SESSION_STORAGE_KEY,
  PARTNER_TIPE_USAHA_STORAGE_KEY,
  decodeJwtSessionPayload,
} from "@/lib/auth/session-profile-sync";
import { partnerService } from "@/lib/services/partner-directory";

export { AUTH_SESSION_STORAGE_KEY, PARTNER_TIPE_USAHA_STORAGE_KEY };
export {
  saveCustomerPartnerRole,
  getCustomerPartnerInfo,
  type CustomerPartnerInfo,
  type CustomerPartnerLookupInput,
} from "@/lib/auth/customer-partner-lookup";

export type DevUserRole = AppUserRole;

export interface DevRoleProfile {
  id: DevUserRole;
  name: string;
  /** Nama peran lengkap untuk profil & dropdown akun (PRD v4.2) */
  roleLabel: string;
  /** Nama peran ringkas untuk badge navbar yang ruangnya sempit */
  navbarBadgeLabel: string;
  catalogMenuName: string;
  businessMode: BusinessMode;
  tipeUsaha: PartnerTipeUsaha | null;
  description: string;
}

export const DEV_ROLE_PROFILES: Record<DevUserRole, DevRoleProfile> = {
  ADMIN: {
    id: "ADMIN",
    name: "Rani Kusuma",
    roleLabel: "Administrator Penjualan",
    navbarBadgeLabel: "Admin Penjualan",
    catalogMenuName: "Katalog",
    businessMode: "Semua",
    tipeUsaha: null,
    description: "Kelola Master Katalog & Pelanggan",
  },
  PARTNER_PRODUCT: {
    id: "PARTNER_PRODUCT",
    name: "Dimas Pratama",
    roleLabel: "Partner Produk",
    navbarBadgeLabel: "Partner Produk",
    catalogMenuName: "Produk",
    businessMode: "Produk",
    tipeUsaha: "produk",
    description: "Kelola Produk, Pelanggan, Invoice & Order",
  },
  PARTNER_SERVICE: {
    id: "PARTNER_SERVICE",
    name: "Feby Putri",
    roleLabel: "Partner Jasa",
    navbarBadgeLabel: "Partner Jasa",
    catalogMenuName: "Jasa",
    businessMode: "Jasa",
    tipeUsaha: "jasa",
    description: "Kelola Jasa, Pelanggan, Permintaan, Penawaran, Invoice & Order",
  },
};

export function subscribeDevRole(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("araya-dev-role-change", callback);
  window.addEventListener("araya-auth-session-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("araya-dev-role-change", callback);
    window.removeEventListener("araya-auth-session-change", callback);
  };
}

function readStoredAuthSession(): StoredAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as StoredAuthSession;
    }
  } catch {
    /* ignore corrupt session storage */
  }
  return null;
}

export function getStoredDevRole(): DevUserRole {
  if (typeof window === "undefined") return "ADMIN";
  try {
    const stored = localStorage.getItem("araya_dev_active_role");
    if (
      stored === "ADMIN" ||
      stored === "PARTNER_PRODUCT" ||
      stored === "PARTNER_SERVICE"
    ) {
      return stored;
    }
  } catch {
    /* ignore localStorage error */
  }
  return "ADMIN";
}

function getStoredPartnerTipeUsahaSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    const direct = normalizeTipeUsaha(localStorage.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY));
    if (direct) return direct;
    const session = readStoredAuthSession();
    return normalizeTipeUsaha(session?.tipe_usaha) || "";
  } catch {
    return "";
  }
}

function getStoredSessionRoleSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    return raw || "";
  } catch {
    return "";
  }
}

export const getServerStoredDevRole = (): DevUserRole => "ADMIN";
const getServerEmptyString = (): string => "";

export function setStoredDevRole(role: DevUserRole): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("araya_dev_active_role", role);
    const profile = DEV_ROLE_PROFILES[role];
    localStorage.setItem("araya_business_mode", profile.businessMode);
    if (profile.tipeUsaha) {
      localStorage.setItem(PARTNER_TIPE_USAHA_STORAGE_KEY, profile.tipeUsaha);
    } else {
      localStorage.removeItem(PARTNER_TIPE_USAHA_STORAGE_KEY);
    }
    window.dispatchEvent(new Event("araya-dev-role-change"));
    window.dispatchEvent(new Event("araya-product-storage-update"));
  } catch {
    /* ignore localStorage error */
  }
}

export function useDevRole() {
  const isDev = process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER === "true";
  const devRole = useSyncExternalStore(subscribeDevRole, getStoredDevRole, getServerStoredDevRole);
  const rawTipeUsaha = useSyncExternalStore(
    subscribeDevRole,
    getStoredPartnerTipeUsahaSnapshot,
    getServerEmptyString
  );
  const rawSession = useSyncExternalStore(
    subscribeDevRole,
    getStoredSessionRoleSnapshot,
    getServerEmptyString
  );

  let sessionResolved: { role: DevUserRole; tipeUsaha: PartnerTipeUsaha | null } | null = null;
  let sessionName: string | undefined;
  let sessionPartnerId: string | null = null;
  let parsedSession: StoredAuthSession | null = null;
  if (rawSession) {
    try {
      parsedSession = JSON.parse(rawSession) as StoredAuthSession;
    } catch {
      parsedSession = null;
    }
  } else if (!isDev && typeof window !== "undefined") {
    parsedSession = decodeJwtSessionPayload(getAuthSessionToken());
  }

  if (parsedSession) {
    sessionResolved = resolveRoleFromAuthSession(parsedSession);
    if (typeof parsedSession.name === "string" && parsedSession.name.trim()) {
      sessionName = parsedSession.name.trim();
    }
    if (typeof parsedSession.partner_id === "string" && parsedSession.partner_id.trim()) {
      sessionPartnerId = parsedSession.partner_id.trim();
    } else if (typeof parsedSession.partner_id === "number" && Number.isFinite(parsedSession.partner_id)) {
      sessionPartnerId = String(parsedSession.partner_id);
    }
  }

  const storedTipeUsaha = normalizeTipeUsaha(rawTipeUsaha);
  const baseRole: DevUserRole = isDev ? devRole : sessionResolved?.role ?? "ADMIN";
  const tipeUsaha: PartnerTipeUsaha | null = isDev
    ? DEV_ROLE_PROFILES[baseRole].tipeUsaha ?? storedTipeUsaha
    : sessionResolved?.tipeUsaha ?? (baseRole === "PARTNER_PRODUCT" || baseRole === "PARTNER_SERVICE" ? storedTipeUsaha ?? DEV_ROLE_PROFILES[baseRole].tipeUsaha : null);

  const activeRole: DevUserRole = resolveEffectiveRole(baseRole, tipeUsaha);
  const baseProfile = DEV_ROLE_PROFILES[activeRole];
  const profile: DevRoleProfile =
    !isDev && sessionName ? { ...baseProfile, name: sessionName } : baseProfile;
  // Di mode non-dev, prioritaskan partner_id sesi JWT aktual agar Partner non-seed tidak tersaring habis (BR-03).
  const activePartnerId: string | null =
    activeRole === "ADMIN"
      ? null
      : isDev
      ? partnerService.resolveDefaultPartnerForRole(activeRole).partner_id
      : sessionPartnerId;

  const switchRole = (newRole: DevUserRole) => {
    if (!isDev) return;
    setStoredDevRole(newRole);
  };

  return { isDev, activeRole, activePartnerId, tipeUsaha, profile, switchRole };
}
