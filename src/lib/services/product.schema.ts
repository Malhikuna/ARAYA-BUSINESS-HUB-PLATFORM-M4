import { randomInt } from 'node:crypto';
import { z } from 'zod';

const DECIMAL_PRICE_REGEX = /^\d+(?:\.\d{1,2})?$/;
const MAX_PRICE_WHOLE = BigInt('999999999999');

export function normalizeProductType(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const upper = raw.trim().toUpperCase();
  if (upper === 'JASA' || upper === 'SERVICE') return 'SERVICE';
  if (upper === 'BARANG' || upper === 'PRODUK' || upper === 'PRODUCT') return 'PRODUCT';
  return upper;
}

/**
 * Validasi & normalisasi harga ke string desimal presisi 2 digit tanpa konversi float (NFR-04).
 */
function parseDecimalPrice(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: false, message: 'Harga produk/jasa wajib diisi.' };
  }
  const str = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : '') : typeof raw === 'string' ? raw.trim() : '';
  if (!str) {
    return { ok: false, message: 'Harga harus berupa angka yang valid.' };
  }
  if (str.startsWith('-')) {
    return { ok: false, message: 'Harga tidak boleh bernilai negatif.' };
  }
  if (!DECIMAL_PRICE_REGEX.test(str)) {
    return { ok: false, message: 'Harga harus berupa angka desimal valid (maksimal 2 digit desimal).' };
  }
  const [wholePart, fracPart = ''] = str.split('.');
  const whole = BigInt(wholePart);
  const cents = BigInt((fracPart + '00').slice(0, 2));
  if (whole === BigInt(0) && cents === BigInt(0)) {
    return { ok: false, message: 'Harga harus lebih dari 0 dan tidak boleh bernilai negatif.' };
  }
  if (whole > MAX_PRICE_WHOLE) {
    return { ok: false, message: 'Harga maksimal Rp 999.999.999.999,99.' };
  }
  return { ok: true, value: `${whole.toString()}.${(fracPart + '00').slice(0, 2)}` };
}

const decimalPriceSchema = z.unknown().transform((raw, ctx) => {
  const res = parseDecimalPrice(raw);
  if (!res.ok) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.message });
    return z.NEVER;
  }
  return res.value;
});

const productStockSchema = z.preprocess(
  (raw) =>
    typeof raw === 'boolean' || raw === null || (typeof raw === 'string' && raw.trim() === '')
      ? NaN
      : raw,
  z.coerce
    .number({ message: 'Stok harus berupa bilangan bulat yang valid.' })
    .int('Stok harus bilangan bulat.')
    .nonnegative('Stok tidak boleh negatif.')
    .max(999999, 'Stok maksimal 999.999.')
);

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(3, 'SKU minimal 3 karakter.')
    .max(50, 'SKU maksimal 50 karakter.')
    .regex(/^[A-Za-z0-9_-]+$/, 'SKU hanya boleh berisi huruf, angka, tanda hubung (-), dan garis bawah (_).')
    .transform((val) => val.toUpperCase())
    .optional(),
  name: z
    .string({ message: 'Nama produk/jasa tidak boleh kosong.' })
    .trim()
    .min(1, 'Nama produk/jasa tidak boleh kosong.')
    .min(3, 'Nama produk/jasa minimal 3 karakter.')
    .max(50, 'Nama produk/jasa maksimal 50 karakter.')
    .refine((val) => !/^\d+$/.test(val.replace(/\s/g, '')), {
      message: 'Nama produk/jasa tidak boleh hanya berupa angka.',
    })
    .refine((val) => /[a-zA-Z]/.test(val), {
      message: 'Nama produk/jasa harus mengandung huruf.',
    }),
  description: z
    .string({ message: 'Deskripsi wajib diisi (minimal 10 karakter).' })
    .trim()
    .min(10, 'Deskripsi wajib diisi (minimal 10 karakter).')
    .max(250, 'Deskripsi maksimal 250 karakter.'),
  type: z
    .string()
    .trim()
    .transform((val) => normalizeProductType(val))
    .refine((val) => ['PRODUCT', 'SERVICE'].includes(val), {
      message: 'Tipe harus bernilai PRODUCT atau SERVICE.',
    })
    .optional(),
  price: decimalPriceSchema,
  unit: z
    .string()
    .trim()
    .min(1, 'Satuan tidak boleh kosong.')
    .max(12, 'Satuan maksimal 12 huruf.')
    .regex(/^[A-Za-z]+$/, 'Satuan hanya boleh berisi huruf tanpa angka, spasi, atau simbol.')
    .default('pcs'),
  stock: productStockSchema.optional().default(0),
  tax_rate_id: z.string().uuid('ID tarif pajak harus berupa UUID valid.').nullable().optional(),
  // Validasi keberadaan/format UUID partner_id ditangani pada service agar Admin selalu mendapat HTTP 422 (BR-02/BR-03).
  partner_id: z.string().trim().optional(),
  is_active: z.boolean().optional().default(true),
});

// PRD v4.2 Bab 4.2 #1 & Bab 6.2: SKU bersifat read-only & partner_id diabaikan saat update (PUT/PATCH).
export const updateProductSchema = createProductSchema
  .omit({ sku: true, partner_id: true })
  .partial()
  .extend({
    stock: productStockSchema.optional(),
  });

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export interface GetProductsQuery {
  search?: string;
  type?: string;
  is_active?: boolean | string;
  page?: number;
  limit?: number;
  partner_id?: string;
}

export class ProductValidationError extends Error {
  code = 'VALIDATION_ERROR';
  fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string>) {
    super(message);
    this.name = 'ProductValidationError';
    this.fields = fields;
  }
}

export class DuplicateSkuError extends Error {
  code = 'DUPLICATE_SKU';

  constructor(sku: string) {
    super(`Produk atau jasa dengan SKU '${sku}' sudah terdaftar.`);
    this.name = 'DuplicateSkuError';
  }
}

export class ProductNotFoundError extends Error {
  code = 'PRODUCT_NOT_FOUND';

  constructor(id: string) {
    super(`Produk atau jasa dengan ID '${id}' tidak ditemukan.`);
    this.name = 'ProductNotFoundError';
  }
}

export class ProductHasTransactionsError extends Error {
  code = 'CANNOT_DELETE_PRODUCT';

  constructor(message: string) {
    super(message);
    this.name = 'ProductHasTransactionsError';
  }
}

export class ProductUnprocessableError extends Error {
  code = 'UNPROCESSABLE_ENTITY';
  fields?: Record<string, string>;

  constructor(message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'ProductUnprocessableError';
    this.fields = fields;
  }
}

export function generateAutoSku(type: 'PRODUCT' | 'SERVICE'): string {
  const period = new Date().toISOString().slice(0, 7).replace('-', '');
  const prefix = type === 'SERVICE' ? 'SRV' : 'PRD';
  return `${prefix}-${period}-${randomInt(1000, 10000)}`;
}

export function formatZodError(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'root';
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}
