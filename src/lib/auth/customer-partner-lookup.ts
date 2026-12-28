import { partnerService } from "@/lib/services/partner-directory";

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

function buildPartnerInfo(
  role: "PARTNER_PRODUCT" | "PARTNER_SERVICE",
  partnerId?: string
): CustomerPartnerInfo {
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
