import { prisma } from '../prisma';
import { getTodayWibIsoDate, normalizeInvoiceStatus, normalizeOrderStatus } from '../invoice-order-helpers';
import {
  InvoiceOrderForbiddenError,
  InvoiceOrderNotFoundError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
  serializeOrderRecord,
  toDbOrderStatus,
  updateOrderStatusSchema,
  UUID_REGEX,
} from './invoice-order.schema';

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export const ORDER_INCLUDE = {
  customers: { select: { id: true, name: true, email: true, phone: true, address: true } },
  partner_profiles: { select: { partner_id: true, tipe_usaha: true, nama_usaha: true, is_verified: true } },
  invoices: {
    select: {
      id: true,
      invoice_number: true,
      tracking_code: true,
      status: true,
      paid_at: true,
      payment_method: true,
      quotations: { select: { id: true, quotation_number: true } },
    },
  },
  order_items: {
    include: {
      products_services: { select: { id: true, sku: true, name: true, unit: true, type: true } },
    },
  },
} as const;

export async function generateOrderNumber(tx: PrismaTx): Promise<string> {
  const now = new Date();
  const [year, month] = getTodayWibIsoDate().split('-');
  const period = `${year}${month}`;
  const seq = await tx.document_sequences.upsert({
    where: { document_type_period: { document_type: 'ORDER', period } },
    update: { last_number: { increment: 1 }, updated_at: now },
    create: { document_type: 'ORDER', period, last_number: 1 },
  });
  return `ORD-${period}-${String(seq.last_number).padStart(4, '0')}`;
}

/**
 * Daftar Order milik Partner (PRD v4.2):
 * Hanya mengembalikan Order yang invoice-nya sudah Lunas (PAID/lunas).
 */
export async function getPartnerOrders(query: {
  partner_id: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {
    partner_id: query.partner_id,
    invoices: { status: { in: ['PAID', 'lunas'] } },
  };

  if (query.status) {
    const dbStatus = toDbOrderStatus(query.status);
    if (dbStatus) {
      where.status = dbStatus;
    }
  }
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { order_number: { contains: q, mode: 'insensitive' as const } },
      { customers: { name: { contains: q, mode: 'insensitive' as const } } },
      { invoices: { invoice_number: { contains: q, mode: 'insensitive' as const } } },
      { invoices: { tracking_code: { contains: q, mode: 'insensitive' as const } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.orders.findMany({
      where,
      skip,
      take: limit,
      include: ORDER_INCLUDE,
      orderBy: { created_at: 'desc' },
    }),
    prisma.orders.count({ where }),
  ]);

  return {
    items: items.map(serializeOrderRecord),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getPartnerOrderById(id: string, partnerId: string) {
  const isUuid = UUID_REGEX.test(id);
  const order = await prisma.orders.findFirst({
    where: isUuid ? { OR: [{ id }, { order_number: id }] } : { order_number: id },
    include: ORDER_INCLUDE,
  });
  if (!order) {
    throw new InvoiceOrderNotFoundError(`Order '${id}' tidak ditemukan.`, 'ORDER_NOT_FOUND');
  }
  if (order.partner_id !== partnerId) {
    throw new InvoiceOrderForbiddenError('Anda tidak memiliki akses ke order milik Partner lain.');
  }
  return serializeOrderRecord(order);
}

/**
 * Perbarui progres status Order Partner (UC-08 / BR-09):
 * Transisi satu arah ketat: baru -> diproses -> selesai (selesai terkunci permanen).
 */
export async function updatePartnerOrderStatus(id: string, partnerId: string, rawInput: unknown) {
  const parsed = updateOrderStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fields[issue.path.join('.') || 'status'] = issue.message;
    }
    throw new InvoiceOrderValidationError('Payload pembaruan status order tidak valid.', fields);
  }

  const isUuid = UUID_REGEX.test(id);
  const order = await prisma.orders.findFirst({
    where: isUuid ? { OR: [{ id }, { order_number: id }] } : { order_number: id },
    include: ORDER_INCLUDE,
  });

  if (!order) {
    throw new InvoiceOrderNotFoundError(`Order '${id}' tidak ditemukan.`, 'ORDER_NOT_FOUND');
  }
  if (order.partner_id !== partnerId) {
    throw new InvoiceOrderForbiddenError('Anda tidak memiliki akses mengubah status order milik Partner lain.');
  }
  if (order.invoices && normalizeInvoiceStatus(order.invoices.status) !== 'PAID') {
    throw new InvoiceOrderUnprocessableError(
      'Order belum dapat diproses karena invoice terkait belum berstatus Lunas (BR-08).',
      'INVOICE_UNPAID'
    );
  }

  const currentStatus = normalizeOrderStatus(order.status);
  const nextStatus = parsed.data.status;
  const nextDbStatus = toDbOrderStatus(nextStatus);

  if (currentStatus === 'selesai') {
    throw new InvoiceOrderUnprocessableError(
      'Order sudah selesai dan bersifat final, tidak dapat diubah lagi (BR-09).',
      'ORDER_FINALIZED'
    );
  }
  if (currentStatus === 'baru' && nextStatus !== 'diproses') {
    throw new InvoiceOrderUnprocessableError(
      "Order berstatus 'baru' harus diubah ke 'diproses' terlebih dahulu sebelum diselesaikan (BR-09).",
      'INVALID_ORDER_TRANSITION'
    );
  }
  if (currentStatus === 'diproses' && nextStatus !== 'selesai') {
    throw new InvoiceOrderUnprocessableError(
      "Order berstatus 'diproses' hanya dapat dilanjutkan ke status 'selesai' (BR-09).",
      'INVALID_ORDER_TRANSITION'
    );
  }

  const updated = await prisma.orders.update({
    where: { id: order.id },
    data: {
      status: nextDbStatus ?? 'PROCESSING',
      status_updated_at: new Date(),
    },
    include: ORDER_INCLUDE,
  });

  return serializeOrderRecord(updated);
}
