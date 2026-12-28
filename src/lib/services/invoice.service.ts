import { randomInt } from 'node:crypto';
import { toCanonicalIndonesianPhone, validateIndonesianPhone } from '../phone-format';
import { prisma } from '../prisma';
import { calculateQuotationTotals } from './calculation.service';
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  buildM5TrackUrl,
  DEFAULT_INVOICE_DUE_DAYS,
  getTodayWibIsoDate,
} from '../invoice-order-helpers';
import {
  InvoiceOrderConflictError,
  InvoiceOrderForbiddenError,
  InvoiceOrderNotFoundError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
  resolvePartnerMeta,
  serializeInvoiceRecord,
  UUID_REGEX,
} from './invoice-order.schema';

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export const INVOICE_INCLUDE = {
  customers: { select: { id: true, name: true, email: true, phone: true, address: true } },
  partner_profiles: { select: { partner_id: true, tipe_usaha: true, nama_usaha: true, is_verified: true } },
  quotations: { select: { id: true, quotation_number: true, notes: true } },
  orders: { select: { id: true, order_number: true, status: true, status_updated_at: true } },
  invoice_items: {
    include: {
      products_services: { select: { id: true, sku: true, name: true, unit: true, type: true } },
    },
  },
} as const;

export async function generateInvoiceNumber(tx: PrismaTx): Promise<string> {
  const now = new Date();
  const [year, month] = getTodayWibIsoDate().split('-');
  const period = `${year}${month}`;
  const seq = await tx.document_sequences.upsert({
    where: { document_type_period: { document_type: 'INVOICE', period } },
    update: { last_number: { increment: 1 }, updated_at: now },
    create: { document_type: 'INVOICE', period, last_number: 1 },
  });
  return `INV-${period}-${String(seq.last_number).padStart(4, '0')}`;
}

export async function generateUniqueTrackingCode(tx: PrismaTx): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const candidate = String(randomInt(10000000, 100000000));
    const existing = await tx.invoices.findUnique({
      where: { tracking_code: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error('Gagal menghasilkan kode lacak 8 digit yang unik.');
}

export function buildDueDateFromToday(days = DEFAULT_INVOICE_DUE_DAYS): { invoiceDate: Date; dueDate: Date } {
  const [year, month, day] = getTodayWibIsoDate().split('-').map(Number);
  const invoiceDate = new Date(Date.UTC(year, month - 1, day));
  const dueDate = new Date(invoiceDate.getTime() + days * 86400000);
  return { invoiceDate, dueDate };
}

/**
 * Konversi penawaran Disetujui menjadi Invoice Belum lunas + kode lacak 8 digit (UC-06 / PRD v4.2).
 * Order TIDAK dibuat di sini; Order baru terbentuk saat webhook Midtrans menyatakan Lunas.
 */
export async function convertQuotationToInvoice(quotationId: string, authPartnerId: string) {
  const isUuid = UUID_REGEX.test(quotationId);
  const quotation = await prisma.quotations.findFirst({
    where: isUuid ? { OR: [{ id: quotationId }, { quotation_number: quotationId }] } : { quotation_number: quotationId },
    include: {
      customers: true,
      invoices: { select: { id: true, invoice_number: true } },
      quotation_items: { include: { products_services: true } },
    },
  });

  if (!quotation) {
    throw new InvoiceOrderNotFoundError(`Penawaran '${quotationId}' tidak ditemukan.`, 'QUOTATION_NOT_FOUND');
  }
  if (quotation.partner_id !== authPartnerId) {
    throw new InvoiceOrderForbiddenError('Anda tidak memiliki akses menerbitkan invoice dari penawaran partner lain.');
  }
  if (quotation.status !== 'disetujui') {
    throw new InvoiceOrderUnprocessableError(
      `Hanya penawaran berstatus 'disetujui' yang dapat diterbitkan menjadi invoice. Status saat ini: '${quotation.status}'.`,
      'QUOTATION_NOT_APPROVED'
    );
  }
  if (quotation.invoices) {
    throw new InvoiceOrderConflictError(
      `Invoice (${quotation.invoices.invoice_number}) untuk penawaran ini sudah pernah diterbitkan.`,
      'INVOICE_ALREADY_EXISTS'
    );
  }
  if (quotation.quotation_items.length === 0) {
    throw new InvoiceOrderUnprocessableError('Penawaran tidak memiliki item untuk dijadikan invoice.');
  }

  const { invoiceDate, dueDate } = buildDueDateFromToday(DEFAULT_INVOICE_DUE_DAYS);
  const totals = calculateQuotationTotals(
    quotation.quotation_items.map((it) => ({
      product_service_id: it.product_service_id,
      description: it.description ?? it.products_services.name,
      quantity: Number(it.quantity),
      unit_price: String(it.unit_price),
      discount_amount: String(it.discount_amount),
      tax_rate: '0.00',
    }))
  );

  const created = await prisma.$transaction(async (tx) => {
    const duplicate = await tx.invoices.findUnique({
      where: { quotation_id: quotation.id },
      select: { id: true, invoice_number: true },
    });
    if (duplicate) {
      throw new InvoiceOrderConflictError(
        `Invoice (${duplicate.invoice_number}) untuk penawaran ini sudah pernah diterbitkan.`,
        'INVOICE_ALREADY_EXISTS'
      );
    }

    const invoiceNumber = await generateInvoiceNumber(tx);
    const trackingCode = await generateUniqueTrackingCode(tx);

    return tx.invoices.create({
      data: {
        invoice_number: invoiceNumber,
        tracking_code: trackingCode,
        quotation_id: quotation.id,
        order_id: null,
        customer_id: quotation.customer_id,
        partner_id: quotation.partner_id,
        invoice_date: invoiceDate,
        due_date: dueDate,
        status: 'UNPAID',
        subtotal: totals.formatted.subtotal,
        discount_amount: totals.formatted.total_discount,
        tax_amount: '0.00',
        total_amount: totals.formatted.grand_total,
        invoice_items: {
          create: totals.calculatedItems.map((it) => ({
            product_service_id: it.product_service_id,
            description: it.description ?? null,
            quantity: it.quantity,
            unit_price: it.formatted.unit_price,
            discount_amount: it.formatted.discount_amount,
            tax_rate: '0.00',
            tax_amount: '0.00',
            subtotal: it.formatted.subtotal,
            total_amount: it.formatted.total_amount,
          })),
        },
      },
      include: INVOICE_INCLUDE,
    });
  });

  const serialized = serializeInvoiceRecord(created);
  return {
    ...serialized,
    track_url: buildM5TrackUrl(created.tracking_code, process.env.M5_TRACK_URL ?? process.env.NEXT_PUBLIC_M5_TRACK_URL ?? ''),
  };
}

export async function getPartnerInvoices(query: {
  partner_id: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { partner_id: query.partner_id };
  if (query.status) {
    const s = query.status.trim().toLowerCase();
    if (s === 'paid' || s === 'lunas') {
      where.status = { in: ['PAID', 'lunas'] };
    } else if (s === 'unpaid' || s === 'belum_lunas') {
      where.status = { in: ['UNPAID', 'belum_lunas'] };
    }
  }
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { invoice_number: { contains: q, mode: 'insensitive' as const } },
      { tracking_code: { contains: q, mode: 'insensitive' as const } },
      { customers: { name: { contains: q, mode: 'insensitive' as const } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.invoices.findMany({
      where,
      skip,
      take: limit,
      include: INVOICE_INCLUDE,
      orderBy: { created_at: 'desc' },
    }),
    prisma.invoices.count({ where }),
  ]);

  return {
    items: items.map(serializeInvoiceRecord),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getPartnerInvoiceById(id: string, partnerId: string) {
  const isUuid = UUID_REGEX.test(id);
  const invoice = await prisma.invoices.findFirst({
    where: isUuid ? { OR: [{ id }, { invoice_number: id }] } : { invoice_number: id },
    include: INVOICE_INCLUDE,
  });
  if (!invoice) {
    throw new InvoiceOrderNotFoundError(`Invoice '${id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
  }
  if (invoice.partner_id !== partnerId) {
    throw new InvoiceOrderForbiddenError('Anda tidak memiliki akses ke invoice milik Partner lain.');
  }
  return serializeInvoiceRecord(invoice);
}

export async function sendInvoiceViaWhatsApp(id: string, partnerId: string) {
  const isUuid = UUID_REGEX.test(id);
  const invoice = await prisma.invoices.findFirst({
    where: isUuid ? { OR: [{ id }, { invoice_number: id }] } : { invoice_number: id },
    include: INVOICE_INCLUDE,
  });
  if (!invoice) {
    throw new InvoiceOrderNotFoundError(`Invoice '${id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
  }
  if (invoice.partner_id !== partnerId) {
    throw new InvoiceOrderForbiddenError('Anda tidak memiliki akses mengirim invoice milik Partner lain.');
  }

  const canonicalPhone = toCanonicalIndonesianPhone(invoice.customers.phone || '');
  const phoneError = validateIndonesianPhone(canonicalPhone);
  if (phoneError) {
    throw new InvoiceOrderValidationError(
      `Nomor WhatsApp pelanggan tidak valid: ${phoneError}`,
      { customer_phone: phoneError }
    );
  }

  const partnerMeta = resolvePartnerMeta(
    invoice.partner_id,
    invoice.partner_profiles?.tipe_usaha,
    invoice.partner_profiles?.nama_usaha
  );
  const trackBase = process.env.M5_TRACK_URL ?? process.env.NEXT_PUBLIC_M5_TRACK_URL ?? '';
  const payloadForWa = {
    invoice_number: invoice.invoice_number,
    customer_name: invoice.customers.name,
    customer_phone: canonicalPhone,
    partner_name: partnerMeta.partner_name,
    total_amount: Number(invoice.total_amount),
    tracking_code: invoice.tracking_code,
  };

  const whatsappMessage = buildInvoiceWhatsAppMessage(payloadForWa, trackBase);
  const whatsappUrl = buildInvoiceWhatsAppUrl(payloadForWa, trackBase);
  const trackUrl = buildM5TrackUrl(invoice.tracking_code, trackBase);

  const updated = invoice.sent_at
    ? invoice
    : await prisma.invoices.update({
        where: { id: invoice.id },
        data: { sent_at: new Date(), updated_at: new Date() },
        include: INVOICE_INCLUDE,
      });

  return {
    invoice: serializeInvoiceRecord(updated),
    tracking_code: updated.tracking_code,
    track_url: trackUrl,
    whatsapp_url: whatsappUrl,
    whatsapp_message: whatsappMessage,
  };
}
