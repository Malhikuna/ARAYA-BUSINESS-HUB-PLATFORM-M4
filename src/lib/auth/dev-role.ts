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
import { partnerService } from "@/lib/services/partner-directory";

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

export const AUTH_SESSION_STORAGE_KEY = "araya_auth_session";
export const PARTNER_TIPE_USAHA_STORAGE_KEY = "araya_partner_tipe_usaha";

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
  if (rawSession) {
    try {
      const parsed = JSON.parse(rawSession) as StoredAuthSession;
      sessionResolved = resolveRoleFromAuthSession(parsed);
      if (typeof parsed.name === "string" && parsed.name.trim()) {
        sessionName = parsed.name.trim();
      }
      if (typeof parsed.partner_id === "string" && parsed.partner_id.trim()) {
        sessionPartnerId = parsed.partner_id.trim();
      } else if (typeof parsed.partner_id === "number" && Number.isFinite(parsed.partner_id)) {
        sessionPartnerId = String(parsed.partner_id);
      }
    } catch {
      sessionResolved = null;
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

export interface CustomerPartnerInfo {
  partnerId: string;
  partnerRole: "PARTNER_PRODUCT" | "PARTNER_SERVICE";
  partnerName: string;
  partnerType: "Produk" | "Jasa";
}

export interface CustomerPartnerLookupInput {
  id?: string;
  partnerId?: string;
  name: string;
  phone?: string;
  partnerRole?: "PARTNER_PRODUCT" | "PARTNER_SERVICE";
}

const CUSTOMER_PARTNER_ROLES_STORAGE_KEY = "araya_customer_partner_roles";

function normalizePartnerPhoneKey(phone?: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("62") ? "0" + digits.slice(2) : digits;
}

function readStoredCustomerPartnerRoles(): Record<string, "PARTNER_PRODUCT" | "PARTNER_SERVICE"> {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(CUSTOMER_PARTNER_ROLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, "PARTNER_PRODUCT" | "PARTNER_SERVICE">;
    }
  } catch {
    /* ignore corrupt storage */
  }
  return {};
}

export function saveCustomerPartnerRole(
  id: string | undefined,
  phone: string | undefined,
  role: "PARTNER_PRODUCT" | "PARTNER_SERVICE"
): void {
  if (typeof window === "undefined") return;
  try {
    const map = readStoredCustomerPartnerRoles();
    if (id) map[`id:${id}`] = role;
    const phoneKey = normalizePartnerPhoneKey(phone);
    if (phoneKey) map[`phone:${phoneKey}`] = role;
    sessionStorage.setItem(CUSTOMER_PARTNER_ROLES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage error */
  }
}

function buildPartnerInfo(role: "PARTNER_PRODUCT" | "PARTNER_SERVICE", partnerId?: string): CustomerPartnerInfo {
  const byId = partnerId ? partnerService.findVerifiedById(partnerId) : undefined;
  const record = byId ?? partnerService.resolveDefaultPartnerForRole(role);
  return {
    partnerId: record.partner_id,
    partnerRole: record.partnerRole,
    partnerName: record.nama_usaha,
    partnerType: record.tipe_usaha === "PRODUCT" ? "Produk" : "Jasa",
  };
}

export function getCustomerPartnerInfo(
  customerOrName: string | CustomerPartnerLookupInput
): CustomerPartnerInfo {
  if (typeof customerOrName !== "string") {
    if (customerOrName.partnerId) {
      const matched = partnerService.findVerifiedById(customerOrName.partnerId);
      if (matched) {
        return buildPartnerInfo(matched.partnerRole, matched.partner_id);
      }
      // Pertahankan partner_id non-seed dari M1/M3 agar tidak ditimpa UUID stub hardcoded (BR-03).
      const inferredRole = customerOrName.partnerRole ?? "PARTNER_PRODUCT";
      return {
        partnerId: customerOrName.partnerId,
        partnerRole: inferredRole,
        partnerName: customerOrName.partnerId,
        partnerType: inferredRole === "PARTNER_SERVICE" ? "Jasa" : "Produk",
      };
    }
    if (customerOrName.partnerRole) {
      return buildPartnerInfo(customerOrName.partnerRole);
    }
    const storedMap = readStoredCustomerPartnerRoles();
    const byId = customerOrName.id ? storedMap[`id:${customerOrName.id}`] : undefined;
    if (byId) return buildPartnerInfo(byId);
    const phoneKey = normalizePartnerPhoneKey(customerOrName.phone);
    const byPhone = phoneKey ? storedMap[`phone:${phoneKey}`] : undefined;
    if (byPhone) return buildPartnerInfo(byPhone);
  }

  const name = typeof customerOrName === "string" ? customerOrName : customerOrName.name;
  const lower = (name || "").toLowerCase();
  if (lower.includes("murdo") || lower.includes("karya mandiri")) {
    return buildPartnerInfo("PARTNER_SERVICE");
  }
  return buildPartnerInfo("PARTNER_PRODUCT");
}
