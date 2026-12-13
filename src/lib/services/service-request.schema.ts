import { z } from 'zod';

export const SEEDED_PARTNER_JASA_ID = '00000000-0000-0000-0000-000000000001';
export const SEEDED_USER_PARTNER_JASA_ID = '10000000-0000-0000-0000-000000000001';
export const SEEDED_CUSTOMER_M1_USER_ID = '20000000-0000-0000-0000-000000000017';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PHONE_REGEX = /^[+0-9\s-]{8,20}$/;

const optionalUuidString = z
  .union([
    z.literal(''),
    z.string().trim().uuid('ID jasa diminati (product_service_id) harus berupa UUID yang valid.'),
  ])
  .nullable()
  .optional()
  .transform((val) => (val && val.trim() ? val.trim() : null));

/**
 * Skema validasi payload POST /api/m4/v1/service-requests (Kontrak K-06 PRD v4.2).
 * Mendukung field kanonis K-06 (`phone`, `message`, `product_service_id`) sekaligus alias legacy
 * (`customer_phone`, `description`) agar kompatibel penuh dengan seluruh klien & test.
 */
export const createServiceRequestSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const obj = raw as Record<string, unknown>;
    const resolvedPhone =
      typeof obj.phone === 'string' && obj.phone.trim()
        ? obj.phone
        : obj.customer_phone;
    const resolvedDesc =
      typeof obj.message === 'string'
        ? obj.message
        : obj.description;
    return {
      ...obj,
      customer_phone: resolvedPhone,
      description: resolvedDesc,
    };
  },
  z.object({
    partner_id: z.string().trim().min(1, 'ID Partner tujuan wajib diisi.'),
    product_service_id: optionalUuidString,
    customer_name: z
      .string()
      .trim()
      .min(1, 'Nama pelanggan wajib diisi.')
      .max(150, 'Nama pelanggan maksimal 150 karakter.'),
    customer_email: z
      .union([
        z.literal(''),
        z
          .string()
          .trim()
          .email('Format email pelanggan tidak valid.')
          .max(255, 'Email maksimal 255 karakter.'),
      ])
      .nullable()
      .optional(),
    customer_phone: z
      .string()
      .trim()
      .regex(PHONE_REGEX, 'Nomor telepon/WA minimal 8 digit dan maksimal 20 karakter.'),
    title: z
      .string()
      .trim()
      .min(3, 'Judul permintaan jasa minimal 3 karakter.')
      .max(200, 'Judul maksimal 200 karakter.'),
    description: z.string().trim().max(2000, 'Deskripsi maksimal 2000 karakter.').nullable().optional(),
  })
);

export type CreateServiceRequestInput = z.infer<typeof createServiceRequestSchema>;

export class ServiceRequestValidationError extends Error {
  code = 'VALIDATION_ERROR';
  constructor(message: string, public fields: Record<string, string>) {
    super(message);
    this.name = 'ServiceRequestValidationError';
  }
}

export class ServiceRequestUnprocessableError extends Error {
  constructor(message: string, public code = 'UNPROCESSABLE_ENTITY') {
    super(message);
    this.name = 'ServiceRequestUnprocessableError';
  }
}

export class ServiceRequestForbiddenError extends Error {
  code = 'FORBIDDEN';
  constructor(message: string) {
    super(message);
    this.name = 'ServiceRequestForbiddenError';
  }
}

export class ServiceRequestNotFoundError extends Error {
  code = 'SERVICE_REQUEST_NOT_FOUND';
  constructor(id: string) {
    super(`Permintaan jasa dengan ID '${id}' tidak ditemukan.`);
    this.name = 'ServiceRequestNotFoundError';
  }
}
