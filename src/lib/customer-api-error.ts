import type { FormErrors } from "@/types/customer";

export const MIN_CUSTOMER_NAME_LENGTH = 3;
export const MAX_CUSTOMER_NAME_LENGTH_API = 80;
export const MAX_CUSTOMER_EMAIL_LENGTH_API = 100;
export const MAX_CUSTOMER_ADDRESS_LENGTH_API = 160;

/**
 * Validasi nama pelanggan di FE yang selaras penuh dengan `customer.service.ts` (BR-04):
 * wajib diisi, minimal 3 karakter, mengandung huruf, dan tidak boleh angka saja.
 */
export function validateCustomerName(rawName: string): string | null {
  const name = rawName.trim();
  if (!name) return "Isi nama pelanggan, misalnya PT Maju Bersama.";
  if (name.length > MAX_CUSTOMER_NAME_LENGTH_API) {
    return `Nama pelanggan maksimal ${MAX_CUSTOMER_NAME_LENGTH_API} karakter.`;
  }
  if (/^\d+$/.test(name.replace(/\s/g, ""))) {
    return "Nama pelanggan tidak boleh hanya berupa angka.";
  }
  if (!/[a-zA-Z]/.test(name)) {
    return "Nama pelanggan harus mengandung huruf.";
  }
  if (name.length < MIN_CUSTOMER_NAME_LENGTH) {
    return `Nama pelanggan minimal ${MIN_CUSTOMER_NAME_LENGTH} karakter.`;
  }
  return null;
}

interface ErrorEnvelopeShape {
  code?: unknown;
  message?: unknown;
  error?: {
    code?: unknown;
    message?: unknown;
    fields?: Record<string, unknown> | null;
  } | null;
}

export interface ParsedCustomerApiError {
  field: keyof FormErrors;
  error: string;
}

/**
 * Parser respons error API Pelanggan sesuai amplop standar backend
 * `{ success: false, error: { code, message, fields } }` (TC-M4US1-06 / HTTP 409).
 */
export function parseCustomerApiError(
  status: number,
  payload: unknown,
  fallbackMessage = "Gagal menyimpan data pelanggan."
): ParsedCustomerApiError {
  const body =
    payload && typeof payload === "object" ? (payload as ErrorEnvelopeShape) : {};
  const errorObj = body.error && typeof body.error === "object" ? body.error : null;

  const code = String(errorObj?.code ?? body.code ?? "").trim().toUpperCase();
  const message =
    typeof errorObj?.message === "string" && errorObj.message.trim()
      ? errorObj.message.trim()
      : typeof body.message === "string" && body.message.trim()
      ? body.message.trim()
      : "";
  const fields =
    errorObj?.fields && typeof errorObj.fields === "object" ? errorObj.fields : null;

  if (code === "DUPLICATE_EMAIL" || (status === 409 && typeof fields?.email === "string")) {
    return {
      field: "email",
      error:
        (typeof fields?.email === "string" && fields.email.trim()) ||
        message ||
        "Alamat email sudah terdaftar untuk pelanggan lain.",
    };
  }

  if (code === "DUPLICATE_PHONE" || (status === 409 && typeof fields?.phone === "string")) {
    return {
      field: "phone",
      error:
        (typeof fields?.phone === "string" && fields.phone.trim()) ||
        message ||
        "Nomor WhatsApp sudah terdaftar. Gunakan nomor lain.",
    };
  }

  if (fields) {
    if (typeof fields.partner_id === "string" && fields.partner_id.trim()) {
      return { field: "partnerId", error: fields.partner_id.trim() };
    }
    const fieldOrder: Array<keyof FormErrors> = ["name", "phone", "email", "address"];
    for (const key of fieldOrder) {
      const val = fields[key];
      if (typeof val === "string" && val.trim()) {
        return { field: key, error: val.trim() };
      }
    }
  }

  return {
    field: "name",
    error: message || fallbackMessage,
  };
}
