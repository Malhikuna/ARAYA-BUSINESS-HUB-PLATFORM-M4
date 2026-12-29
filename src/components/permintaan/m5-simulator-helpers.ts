import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";
import {
  MAX_CUSTOMER_EMAIL_LENGTH_API,
  MAX_CUSTOMER_NAME_LENGTH_API,
  validateCustomerName,
} from "@/lib/customer-api-error";
import {
  toCanonicalIndonesianPhone,
  validateIndonesianPhone,
} from "@/lib/phone-format";

export const MAX_M5_TITLE_LENGTH = 200;
export const MAX_M5_CUSTOMER_NAME_LENGTH = MAX_CUSTOMER_NAME_LENGTH_API;
export const MAX_M5_EMAIL_LENGTH = MAX_CUSTOMER_EMAIL_LENGTH_API;
export const MAX_M5_PHONE_LENGTH = 20;
export const MAX_M5_DESC_LENGTH = 2000;

const M5_PHONE_CHARS_REGEX = /^[+0-9\s-]+$/;
const M5_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface M5PartnerOption {
  value: string;
  label: string;
}

export interface M5SimulatorValidationInput {
  partnerId: string;
  title: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  description: string;
}

export function buildM5PartnerOptions(partners: VerifiedPartnerRecord[]): M5PartnerOption[] {
  return partners.map((partner) => ({
    value: partner.partner_id,
    label:
      partner.tipe_usaha === "SERVICE"
        ? `${partner.nama_usaha} — Partner Jasa Terverifikasi`
        : `${partner.nama_usaha} — Partner Produk (uji tolak)`,
  }));
}

/**
 * Validasi formulir Simulator M5 agar 100% selaras dengan `createServiceRequestSchema` BE PR #134.
 */
export function validateM5SimulatorForm(
  input: M5SimulatorValidationInput
): Record<string, string> {
  const fields: Record<string, string> = {};

  if (!input.partnerId.trim()) {
    fields.partner_id = "Pilih partner tujuan terlebih dahulu.";
  }

  const title = input.title.trim();
  if (title.length < 3 || title.length > MAX_M5_TITLE_LENGTH) {
    fields.title = `Judul permintaan wajib 3–${MAX_M5_TITLE_LENGTH} karakter.`;
  }

  const nameError = validateCustomerName(input.customerName);
  if (nameError) {
    fields.customer_name = nameError;
  }

  const phone = input.customerPhone.trim();
  if (!phone) {
    fields.phone = "Nomor telepon / WhatsApp pelanggan wajib diisi.";
  } else if (!M5_PHONE_CHARS_REGEX.test(phone)) {
    fields.phone = "Nomor telepon hanya boleh berisi angka, spasi, tanda hubung (-), atau awalan +62.";
  } else {
    const phoneError = validateIndonesianPhone(toCanonicalIndonesianPhone(phone));
    if (phoneError) fields.phone = phoneError;
  }

  const email = input.customerEmail.trim();
  if (email) {
    if (!M5_EMAIL_REGEX.test(email)) {
      fields.customer_email = "Format email tidak valid.";
    } else if (email.length > MAX_M5_EMAIL_LENGTH) {
      fields.customer_email = `Email maksimal ${MAX_M5_EMAIL_LENGTH} karakter.`;
    }
  }

  if (input.description.trim().length > MAX_M5_DESC_LENGTH) {
    fields.message = `Deskripsi maksimal ${MAX_M5_DESC_LENGTH} karakter.`;
  }

  return fields;
}
