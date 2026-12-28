import { z } from 'zod';
import { toCanonicalIndonesianPhone, validateIndonesianPhone } from '../phone-format';
import { partnerService } from './partner-directory';
import { formatDecimalValue } from './quotation.schema';
import {
  computeDefaultInvoiceDueDate,
  getTodayWibIsoDate,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
  normalizeOrderStatus,
} from '../invoice-order-helpers';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TRACKING_CODE_REGEX = /^\d{8}$/;

export const checkoutItemSchema = z.object({
  product_service_id: z.string().regex(UUID_REGEX, 'ID produk harus berupa UUID yang valid.'),
  quantity: z.coerce
    .number()
    .int('Kuantitas produk harus berupa bilangan bulat.')
    .positive('Kuantitas produk minimal 1.'),
});

export const checkoutInvoiceSchema = z.object({
  partner_id: z.string().trim().min(1, 'ID Partner wajib diisi.'),
  customer_name: z
    .string()
    .trim()
    .min(1, 'Nama pelanggan wajib diisi.')
    .min(3, 'Nama pelanggan minimal 3 karakter.')
    .max(80, 'Nama pelanggan maksimal 80 karakter.')
    .refine((val) => !/^\d+$/.test(val.replace(/\s/g, '')), {
      message: 'Nama pelanggan tidak boleh hanya berupa angka.',
    })
    .refine((val) => /[a-zA-Z]/.test(val), {
      message: 'Nama pelanggan harus mengandung huruf.',
    }),
  customer_phone: z
    .string()
    .trim()
    .min(1, 'Nomor telepon / WhatsApp pelanggan wajib diisi.')
    .regex(/^[+0-9\s-]+$/, 'Nomor telepon hanya boleh berisi angka, spasi, tanda hubung (-), atau awalan +62.')
    .transform((val) => toCanonicalIndonesianPhone(val))
    .superRefine((val, ctx) => {
      const phoneError = validateIndonesianPhone(val);
      if (phoneError) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: phoneError });
      }
    }),
  customer_email: z
    .union([z.literal(''), z.string().trim().email('Format email tidak valid.').max(100, 'Email maksimal 100 karakter.')])
    .nullable()
    .optional(),
  shipping_address: z
    .string()
    .trim()
    .min(5, 'Alamat pengiriman wajib diisi minimal 5 karakter (BR-11).')
    .max(160, 'Alamat pengiriman maksimal 160 karakter.'),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z.array(checkoutItemSchema).min(1, 'Keranjang checkout minimal berisi 1 produk.'),
});

export type CheckoutInvoiceInput = z.infer<typeof checkoutInvoiceSchema>;

export const updateOrderStatusSchema = z.object({
  status: z.enum(['diproses', 'selesai'], {
    message: "Status order hanya dapat diperbarui ke 'diproses' atau 'selesai' (BR-09).",
  }),
});

export const midtransWebhookSchema = z.object({
  order_id: z.string().trim().min(1, 'order_id wajib diisi.'),
  transaction_id: z.string().trim().max(100).optional(),
  status_code: z.union([z.string().trim().min(1), z.number()]).transform((v) => String(v)),
  gross_amount: z.union([z.string().trim().min(1), z.number()]).transform((v) => String(v)),
  signature_key: z.string().trim().min(1, 'signature_key wajib diisi.'),
  transaction_status: z.string().trim().min(1, 'transaction_status wajib diisi.'),
  payment_type: z.string().trim().optional(),
  fraud_status: z.string().trim().optional(),
  settlement_time: z.string().trim().optional(),
});

export type MidtransWebhookInput = z.infer<typeof midtransWebhookSchema>;

export class InvoiceOrderValidationError extends Error {
  code = 'VALIDATION_ERROR';
  constructor(message: string, public fields: Record<string, string>) {
    super(message);
    this.name = 'InvoiceOrderValidationError';
  }
}

export class InvoiceOrderUnauthorizedError extends Error {
  constructor(message: string, public code = 'UNAUTHORIZED') {
    super(message);
    this.name = 'InvoiceOrderUnauthorizedError';
  }
}

export class InvoiceOrderForbiddenError extends Error {
  constructor(message: string, public code = 'FORBIDDEN') {
    super(message);
    this.name = 'InvoiceOrderForbiddenError';
  }
}

export class InvoiceOrderNotFoundError extends Error {
  constructor(message: string, public code = 'NOT_FOUND') {
    super(message);
    this.name = 'InvoiceOrderNotFoundError';
  }
}

export class InvoiceOrderConflictError extends Error {
  constructor(message: string, public code = 'CONFLICT') {
    super(message);
    this.name = 'InvoiceOrderConflictError';
  }
}

export class InvoiceOrderUnprocessableError extends Error {
  constructor(message: string, public code = 'UNPROCESSABLE_ENTITY') {
    super(message);
    this.name = 'InvoiceOrderUnprocessableError';
  }
}

export type DbOrderStatus = 'NEW' | 'PROCESSING' | 'COMPLETED';

/**
 * Memetakan status order API (lowercase) maupun DB (uppercase) ke enum DB PRD v4.2.
 */
export function toDbOrderStatus(status?: string | null): DbOrderStatus | null {
  const lower = String(status ?? '').trim().toLowerCase();
  if (lower === 'baru' || lower === 'new') return 'NEW';
  if (lower === 'diproses' || lower === 'processing') return 'PROCESSING';
  if (lower === 'selesai' || lower === 'completed') return 'COMPLETED';
  return null;
}

export function formatDecimalFixed(val: unknown): string {
  return formatDecimalValue(val);
}

export function formatDateOnlyIso(value?: Date | string | null): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().split('T')[0];
}

export function resolvePartnerMeta(
  partnerId: string,
  tipeUsaha?: string | null,
  namaUsaha?: string | null
) {
  const stub = partnerService.findVerifiedById(partnerId);
  const category =
    stub?.tipe_usaha === 'SERVICE' || tipeUsaha === 'jasa'
      ? 'Layanan Jasa'
      : 'Produk Fisik';
  return {
    partner_name: namaUsaha?.trim() || stub?.nama_usaha || 'Partner Araya',
    partner_category: category,
  };
}

interface SerializableFinancialItem {
  quantity: unknown;
  unit_price: unknown;
  discount_amount: unknown;
  tax_rate: unknown;
  tax_amount: unknown;
  subtotal: unknown;
  total_amount: unknown;
  [key: string]: unknown;
}

export function serializeFinancialItems<T extends SerializableFinancialItem>(items: T[]) {
  return items.map((it) => ({
    ...it,
    quantity: formatDecimalFixed(it.quantity),
    unit_price: formatDecimalFixed(it.unit_price),
    discount_amount: formatDecimalFixed(it.discount_amount),
    tax_rate: formatDecimalFixed(it.tax_rate),
    tax_amount: formatDecimalFixed(it.tax_amount),
    subtotal: formatDecimalFixed(it.subtotal),
    total_amount: formatDecimalFixed(it.total_amount),
  }));
}

export function serializeInvoiceRecord<
  T extends {
    partner_id: string;
    status: string;
    invoice_date: Date | string;
    due_date: Date | string | null;
    subtotal: unknown;
    discount_amount: unknown;
    tax_amount: unknown;
    total_amount: unknown;
    partner_profiles?: { tipe_usaha?: string | null; nama_usaha?: string | null } | null;
    invoice_items?: SerializableFinancialItem[];
  },
>(row: T) {
  const invoiceDateIso = formatDateOnlyIso(row.invoice_date) ?? getTodayWibIsoDate();
  const dueDateIso = formatDateOnlyIso(row.due_date) ?? computeDefaultInvoiceDueDate(invoiceDateIso);
  const canonical = normalizeInvoiceStatus(row.status);
  const partnerMeta = resolvePartnerMeta(
    row.partner_id,
    row.partner_profiles?.tipe_usaha,
    row.partner_profiles?.nama_usaha
  );
  const isOverdue = isInvoiceOverdue(
    { status: canonical === 'PAID' ? 'lunas' : 'belum_lunas', due_date: dueDateIso },
    getTodayWibIsoDate()
  );

  return {
    ...row,
    ...partnerMeta,
    invoice_date: invoiceDateIso,
    due_date: dueDateIso,
    status: canonical === 'PAID' ? 'lunas' : 'belum_lunas',
    canonical_status: canonical,
    is_overdue: isOverdue,
    subtotal: formatDecimalFixed(row.subtotal),
    discount_amount: formatDecimalFixed(row.discount_amount),
    tax_amount: formatDecimalFixed(row.tax_amount),
    total_amount: formatDecimalFixed(row.total_amount),
    ...(row.invoice_items ? { invoice_items: serializeFinancialItems(row.invoice_items) } : {}),
  };
}

export function serializeOrderRecord<
  T extends {
    partner_id: string;
    status: string;
    subtotal: unknown;
    discount_amount: unknown;
    tax_amount: unknown;
    total_amount: unknown;
    partner_profiles?: { tipe_usaha?: string | null; nama_usaha?: string | null } | null;
    invoices?: {
      id: string;
      invoice_number: string;
      tracking_code: string;
      status: string;
      paid_at: Date | null;
      quotations?: { quotation_number: string } | null;
    } | null;
    order_items?: SerializableFinancialItem[];
  },
>(row: T) {
  const partnerMeta = resolvePartnerMeta(
    row.partner_id,
    row.partner_profiles?.tipe_usaha,
    row.partner_profiles?.nama_usaha
  );
  const invStatus = row.invoices
    ? normalizeInvoiceStatus(row.invoices.status) === 'PAID'
      ? 'lunas'
      : 'belum_lunas'
    : 'lunas';

  return {
    ...row,
    ...partnerMeta,
    status: normalizeOrderStatus(row.status),
    tracking_code: row.invoices?.tracking_code ?? null,
    invoice_id: row.invoices?.id ?? null,
    invoice_number: row.invoices?.invoice_number ?? null,
    invoice_status: invStatus,
    invoice_paid_at: row.invoices?.paid_at ? row.invoices.paid_at.toISOString() : null,
    quotation_number: row.invoices?.quotations?.quotation_number ?? null,
    subtotal: formatDecimalFixed(row.subtotal),
    discount_amount: formatDecimalFixed(row.discount_amount),
    tax_amount: formatDecimalFixed(row.tax_amount),
    total_amount: formatDecimalFixed(row.total_amount),
    ...(row.order_items ? { order_items: serializeFinancialItems(row.order_items) } : {}),
  };
}
