import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma } from '../prisma';
import {
  computeDefaultInvoiceDueDate,
  getTodayWibIsoDate,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
} from '../invoice-order-helpers';
import { generateOrderNumber } from './order.service';
import {
  formatDateOnlyIso,
  formatDecimalFixed,
  InvoiceOrderConflictError,
  InvoiceOrderForbiddenError,
  InvoiceOrderNotFoundError,
  InvoiceOrderValidationError,
  midtransWebhookSchema,
  resolvePartnerMeta,
  TRACKING_CODE_REGEX,
} from './invoice-order.schema';

const DEV_MIDTRANS_FALLBACK_KEY = 'araya-midtrans-dev-server-key';

const TRACKING_INVOICE_INCLUDE = {
  customers: { select: { id: true, name: true, phone: true } },
  partner_profiles: { select: { partner_id: true, tipe_usaha: true } },
  orders: {
    select: {
      id: true,
      order_number: true,
      status: true,
      shipping_address: true,
      created_at: true,
      status_updated_at: true,
    },
  },
  invoice_items: {
    include: {
      products_services: { select: { id: true, name: true, unit: true, type: true } },
    },
  },
} as const;

export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string
): string {
  return createHash('sha512').update(`${orderId}${statusCode}${grossAmount}${serverKey}`).digest('hex');
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  signatureKey: string,
  serverKey: string
): boolean {
  const expected = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);
  const actualBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Pelacakan publik pesanan/invoice tanpa login menggunakan kode lacak 8 digit (PRD v4.2 / UC-07).
 */
export async function getTrackingByCode(rawCode: string) {
  const code = rawCode.trim();
  if (!TRACKING_CODE_REGEX.test(code)) {
    throw new InvoiceOrderValidationError('Kode lacak harus berupa 8 digit angka.', {
      kode: 'Masukkan kode lacak 8 digit angka yang valid.',
    });
  }

  const invoice = await prisma.invoices.findUnique({
    where: { tracking_code: code },
    include: TRACKING_INVOICE_INCLUDE,
  });

  if (!invoice) {
    throw new InvoiceOrderNotFoundError('Kode lacak tidak ditemukan.', 'TRACKING_CODE_NOT_FOUND');
  }

  const canonical = normalizeInvoiceStatus(invoice.status);
  const invoiceDateIso = formatDateOnlyIso(invoice.invoice_date) ?? getTodayWibIsoDate();
  const dueDateIso = formatDateOnlyIso(invoice.due_date) ?? computeDefaultInvoiceDueDate(invoiceDateIso);
  const isOverdue = isInvoiceOverdue(
    { status: canonical === 'PAID' ? 'lunas' : 'belum_lunas', due_date: dueDateIso },
    getTodayWibIsoDate()
  );
  const partnerMeta = resolvePartnerMeta(invoice.partner_id, invoice.partner_profiles?.tipe_usaha);

  return {
    tracking_code: invoice.tracking_code,
    invoice_id: invoice.id,
    invoice_number: invoice.invoice_number,
    invoice_status: canonical === 'PAID' ? 'lunas' : 'belum_lunas',
    is_overdue: isOverdue,
    can_pay: canonical !== 'PAID',
    invoice_date: invoiceDateIso,
    due_date: dueDateIso,
    paid_at: invoice.paid_at ? invoice.paid_at.toISOString() : null,
    payment_method: invoice.payment_method,
    subtotal: formatDecimalFixed(invoice.subtotal),
    discount_amount: formatDecimalFixed(invoice.discount_amount),
    tax_amount: '0.00',
    total_amount: formatDecimalFixed(invoice.total_amount),
    shipping_address: invoice.shipping_address,
    partner: {
      partner_id: invoice.partner_id,
      nama_usaha: partnerMeta.partner_name,
      kategori: partnerMeta.partner_category,
    },
    customer: {
      name: invoice.customers.name,
      phone: invoice.customers.phone,
    },
    items: invoice.invoice_items.map((it) => ({
      id: it.id,
      name: it.description || it.products_services.name,
      unit: it.products_services.unit,
      quantity: formatDecimalFixed(it.quantity),
      unit_price: formatDecimalFixed(it.unit_price),
      subtotal: formatDecimalFixed(it.subtotal),
    })),
    order: invoice.orders
      ? {
          id: invoice.orders.id,
          order_number: invoice.orders.order_number,
          status: invoice.orders.status,
          shipping_address: invoice.orders.shipping_address,
          created_at: invoice.orders.created_at.toISOString(),
          status_updated_at: invoice.orders.status_updated_at.toISOString(),
        }
      : null,
  };
}

export interface CreatePaymentOptions {
  serverKey?: string;
  isProduction?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Inisiasi transaksi Midtrans Snap baru dari halaman Lacak tanpa login (PRD v4.2):
 * Tetap diperbolehkan meski sudah lewat jatuh tempo selama invoice berstatus Belum lunas.
 */
export async function createPaymentForTrackingCode(rawCode: string, options: CreatePaymentOptions = {}) {
  const code = rawCode.trim();
  if (!TRACKING_CODE_REGEX.test(code)) {
    throw new InvoiceOrderValidationError('Kode lacak harus berupa 8 digit angka.', {
      kode: 'Masukkan kode lacak 8 digit angka yang valid.',
    });
  }

  const invoice = await prisma.invoices.findUnique({
    where: { tracking_code: code },
    include: {
      customers: { select: { name: true, email: true, phone: true } },
    },
  });

  if (!invoice) {
    throw new InvoiceOrderNotFoundError('Kode lacak tidak ditemukan.', 'TRACKING_CODE_NOT_FOUND');
  }
  if (normalizeInvoiceStatus(invoice.status) === 'PAID') {
    throw new InvoiceOrderConflictError('Invoice ini sudah lunas dan tidak perlu dibayar lagi.', 'INVOICE_ALREADY_PAID');
  }

  const midtransOrderId = `${invoice.invoice_number}-${Date.now()}`;
  const grossAmountNumber = Math.round(Number(invoice.total_amount));
  const grossAmountStr = formatDecimalFixed(invoice.total_amount);
  const configuredKey = options.serverKey ?? process.env.MIDTRANS_SERVER_KEY;
  const isProd = options.isProduction ?? process.env.MIDTRANS_IS_PRODUCTION === 'true';

  let snapToken = '';
  let paymentUrl = '';
  let mode: 'midtrans' | 'sandbox_stub' = 'sandbox_stub';

  if (configuredKey && configuredKey.trim() && configuredKey !== DEV_MIDTRANS_FALLBACK_KEY) {
    const endpoint = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const authToken = Buffer.from(`${configuredKey.trim()}:`).toString('base64');
    const fetchFn = options.fetchImpl ?? fetch;

    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Basic ${authToken}`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: midtransOrderId,
          gross_amount: grossAmountNumber,
        },
        customer_details: {
          first_name: invoice.customers.name,
          phone: invoice.customers.phone,
          ...(invoice.customers.email ? { email: invoice.customers.email } : {}),
        },
      }),
    });

    const json = (await res.json().catch(() => null)) as { token?: string; redirect_url?: string } | null;
    if (!res.ok || !json?.token || !json?.redirect_url) {
      throw new Error(`Midtrans Snap gagal membuat sesi pembayaran (HTTP ${res.status}).`);
    }
    snapToken = json.token;
    paymentUrl = json.redirect_url;
    mode = 'midtrans';
  } else {
    snapToken = `snap_dev_${randomBytes(12).toString('hex')}`;
    paymentUrl = `https://app.sandbox.midtrans.com/snap/v4/redirection/${snapToken}`;
  }

  await prisma.invoices.update({
    where: { id: invoice.id },
    data: {
      midtrans_order_id: midtransOrderId,
      snap_token: snapToken,
      midtrans_payment_url: paymentUrl,
      updated_at: new Date(),
    },
  });

  return {
    tracking_code: invoice.tracking_code,
    invoice_number: invoice.invoice_number,
    midtrans_order_id: midtransOrderId,
    gross_amount: grossAmountStr,
    snap_token: snapToken,
    payment_url: paymentUrl,
    mode,
  };
}

/**
 * Webhook Midtrans terverifikasi SHA-512 (BR-08 & PRD v4.2):
 * Saat settlement/capture valid, ubah invoice -> Lunas DAN buat Order 'baru' dalam SATU transaksi atomik.
 */
export async function handleMidtransWebhook(rawPayload: unknown, serverKeyOverride?: string) {
  const parsed = midtransWebhookSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fields[issue.path.join('.') || 'root'] = issue.message;
    }
    throw new InvoiceOrderValidationError('Payload webhook Midtrans tidak valid.', fields);
  }

  const data = parsed.data;
  const serverKey =
    serverKeyOverride ??
    process.env.MIDTRANS_SERVER_KEY ??
    (process.env.NODE_ENV !== 'production' ? DEV_MIDTRANS_FALLBACK_KEY : '');

  if (!serverKey) {
    throw new InvoiceOrderForbiddenError('Konfigurasi MIDTRANS_SERVER_KEY belum tersedia.', 'WEBHOOK_NOT_CONFIGURED');
  }

  const isSignatureValid = verifyMidtransSignature(
    data.order_id,
    data.status_code,
    data.gross_amount,
    data.signature_key,
    serverKey
  );
  if (!isSignatureValid) {
    throw new InvoiceOrderForbiddenError('Signature SHA-512 webhook Midtrans tidak valid.', 'INVALID_SIGNATURE');
  }

  const invoice = await prisma.invoices.findFirst({
    where: { OR: [{ midtrans_order_id: data.order_id }, { invoice_number: data.order_id }] },
    include: { invoice_items: true },
  });
  if (!invoice) {
    throw new InvoiceOrderNotFoundError(`Invoice untuk order_id '${data.order_id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
  }

  if (formatDecimalFixed(data.gross_amount) !== formatDecimalFixed(invoice.total_amount)) {
    throw new InvoiceOrderValidationError('Nominal pembayaran webhook tidak sesuai dengan total invoice.', {
      gross_amount: `Diharapkan ${formatDecimalFixed(invoice.total_amount)}, diterima ${formatDecimalFixed(data.gross_amount)}.`,
    });
  }

  const txStatus = data.transaction_status.toLowerCase();
  const fraudStatus = data.fraud_status?.toLowerCase();
  const isPaidEvent = txStatus === 'settlement' || (txStatus === 'capture' && (!fraudStatus || fraudStatus === 'accept'));

  if (!isPaidEvent) {
    return {
      processed: true,
      idempotent: false,
      paid: false,
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      tracking_code: invoice.tracking_code,
      order_created: false,
    };
  }

  return prisma.$transaction(async (tx) => {
    const locked = await tx.invoices.findUnique({
      where: { id: invoice.id },
      include: { invoice_items: true, orders: true },
    });
    if (!locked) {
      throw new InvoiceOrderNotFoundError(`Invoice '${invoice.id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
    }

    if (normalizeInvoiceStatus(locked.status) === 'PAID' && locked.orders) {
      return {
        processed: true,
        idempotent: true,
        paid: true,
        invoice_id: locked.id,
        invoice_number: locked.invoice_number,
        tracking_code: locked.tracking_code,
        order_created: false,
        order_id: locked.orders.id,
        order_number: locked.orders.order_number,
        order_status: locked.orders.status,
      };
    }

    const now = data.settlement_time && Number.isFinite(Date.parse(data.settlement_time))
      ? new Date(data.settlement_time)
      : new Date();
    const orderNumber = await generateOrderNumber(tx);
    const createdOrder = await tx.orders.create({
      data: {
        order_number: orderNumber,
        customer_id: locked.customer_id,
        partner_id: locked.partner_id,
        status: 'baru',
        subtotal: locked.subtotal,
        discount_amount: locked.discount_amount,
        tax_amount: '0.00',
        total_amount: locked.total_amount,
        shipping_address: locked.shipping_address,
        created_at: now,
        status_updated_at: now,
        order_items: {
          create: locked.invoice_items.map((it) => ({
            product_service_id: it.product_service_id,
            quantity: it.quantity,
            unit_price: it.unit_price,
            discount_amount: it.discount_amount,
            tax_rate: 0,
            tax_amount: 0,
            subtotal: it.subtotal,
            total_amount: it.total_amount,
          })),
        },
      },
    });

    await tx.invoices.update({
      where: { id: locked.id },
      data: {
        status: 'PAID',
        paid_at: now,
        payment_method: data.payment_type || 'Midtrans',
        order_id: createdOrder.id,
        updated_at: now,
      },
    });

    return {
      processed: true,
      idempotent: false,
      paid: true,
      invoice_id: locked.id,
      invoice_number: locked.invoice_number,
      tracking_code: locked.tracking_code,
      order_created: true,
      order_id: createdOrder.id,
      order_number: createdOrder.order_number,
      order_status: createdOrder.status,
    };
  });
}
