import type { VerifiedPartnerRecord } from "@/lib/services/partner-directory";

export const MAX_M5_TITLE_LENGTH = 200;
export const MAX_M5_CUSTOMER_NAME_LENGTH = 120;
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

  const name = input.customerName.trim();
  if (name.length < 2 || name.length > MAX_M5_CUSTOMER_NAME_LENGTH) {
    fields.customer_name = `Nama customer wajib 2–${MAX_M5_CUSTOMER_NAME_LENGTH} karakter.`;
  } else if (/^\d+$/.test(name.replace(/\s+/g, "")) || !/[A-Za-z]/.test(name)) {
    fields.customer_name = "Nama customer harus mengandung huruf dan tidak boleh hanya angka.";
  }

  const phone = input.customerPhone.trim();
  const digits = phone.replace(/\D/g, "");
  if (!phone || !M5_PHONE_CHARS_REGEX.test(phone) || digits.length < 10 || digits.length > 15) {
    fields.phone = "Nomor WhatsApp Indonesia tidak valid (10–15 digit, hanya +, angka, spasi, atau -).";
  }

  const email = input.customerEmail.trim();
  if (email && !M5_EMAIL_REGEX.test(email)) {
    fields.customer_email = "Format email tidak valid.";
  }

  if (input.description.trim().length > MAX_M5_DESC_LENGTH) {
    fields.message = `Deskripsi maksimal ${MAX_M5_DESC_LENGTH} karakter.`;
  }

  return fields;
}
