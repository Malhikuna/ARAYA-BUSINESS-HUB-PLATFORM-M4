import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client';
import { prisma } from '../prisma';
import { normalizeInvoiceStatus, normalizeOrderStatus } from '../invoice-order-helpers';
import { generateOrderNumber } from './order.service';
import {
  formatDecimalFixed,
  InvoiceOrderNotFoundError,
  InvoiceOrderUnauthorizedError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
  midtransWebhookSchema,
} from './invoice-order.schema';

const DEV_MIDTRANS_FALLBACK_KEY = 'araya-midtrans-dev-server-key';
const VALID_PAYMENT_STATUSES = new Set(['pending', 'settlement', 'capture', 'deny', 'cancel', 'expire', 'failure']);
const VALID_FRAUD_STATUSES = new Set(['accept', 'challenge', 'deny']);

type WebhookProcessingStatus =
  | 'received'
  | 'processed'
  | 'ignored_duplicate'
  | 'rejected_signature'
  | 'rejected_amount'
  | 'failed';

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

function buildEventKey(orderId: string, txStatus: string, suffix?: string): string {
  return `${orderId}:${txStatus}:${suffix || randomBytes(6).toString('hex')}`.slice(0, 150);
}

function isUniqueError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && (err as { code?: unknown }).code === 'P2002');
}

function buildOrderPayload(
  order: { id: string; order_number: string; status: string } | null | undefined
) {
  return order
    ? { order_id: order.id, order_number: order.order_number, order_status: normalizeOrderStatus(order.status) }
    : {};
}

/**
 * Webhook Midtrans terverifikasi SHA-512 (BR-08, NFR-03, PRO-56 / PR #96):
 * - Mencatat audit log pada tabel webhook_events (rejected_signature, rejected_amount, ignored_duplicate, processed).
 * - Memperbarui status sesi pembayaran pada tabel payments (1:N) berdasarkan midtrans_order_id.
 * - Mengubah invoice -> PAID dan membuat Order DB status 'NEW' (API: 'baru') dalam SATU transaksi atomik.
 */
export async function handleMidtransWebhook(rawPayload: unknown, serverKeyOverride?: string) {
  const parsed = midtransWebhookSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join('.') || 'root'] = issue.message;
    throw new InvoiceOrderValidationError('Payload webhook Midtrans tidak valid.', fields);
  }

  const data = parsed.data;
  const txStatus = data.transaction_status.toLowerCase();
  const rawFraud = data.fraud_status?.trim().toLowerCase() ?? '';
  const fraudStatus = VALID_FRAUD_STATUSES.has(rawFraud) ? rawFraud : null;
  const rawJson = rawPayload as Prisma.InputJsonValue;
  const serverKey =
    serverKeyOverride ??
    (process.env.MIDTRANS_SIGNATURE_SECRET_KEY?.trim() ||
      process.env.MIDTRANS_SERVER_KEY?.trim() ||
      (process.env.NODE_ENV !== 'production' ? DEV_MIDTRANS_FALLBACK_KEY : ''));

  if (!serverKey) {
    throw new InvoiceOrderUnauthorizedError('Konfigurasi MIDTRANS_SERVER_KEY belum tersedia.', 'WEBHOOK_NOT_CONFIGURED');
  }

  // Cari sesi pembayaran 1:N pada tabel payments agar retry pembayaran sebelumnya tetap terlacak
  const payment = await prisma.payments.findUnique({
    where: { midtrans_order_id: data.order_id },
    include: { invoices: { include: { invoice_items: true, orders: true } } },
  });
  const invoice =
    payment?.invoices ??
    (await prisma.invoices.findUnique({
      where: { invoice_number: data.order_id },
      include: { invoice_items: true, orders: true },
    }));

  const baseAudit = {
    provider: 'midtrans',
    invoice_id: invoice?.id ?? null,
    payment_id: payment?.id ?? null,
    midtrans_order_id: data.order_id.slice(0, 60),
    transaction_id: data.transaction_id ?? null,
    transaction_status: txStatus.slice(0, 30),
    fraud_status: fraudStatus,
    status_code: data.status_code.slice(0, 10),
    gross_amount: data.gross_amount.slice(0, 30),
    payment_type: data.payment_type ? data.payment_type.slice(0, 50) : null,
    signature_key: data.signature_key.slice(0, 150),
    raw_payload: rawJson,
  };

  const logAudit = async (
    eventTag: string,
    signatureValid: boolean,
    processingStatus: WebhookProcessingStatus,
    errorMessage?: string
  ) => {
    try {
      await prisma.webhook_events.create({
        data: {
          ...baseAudit,
          event_key: buildEventKey(data.order_id, `${txStatus}:${eventTag}`),
          signature_valid: signatureValid,
          processing_status: processingStatus,
          error_message: errorMessage ?? null,
          processed_at: new Date(),
        },
      });
    } catch (err) {
      if (!isUniqueError(err)) throw err;
    }
  };

  const isSignatureValid = verifyMidtransSignature(
    data.order_id,
    data.status_code,
    data.gross_amount,
    data.signature_key,
    serverKey
  );
  if (!isSignatureValid) {
    await logAudit('rej-sig', false, 'rejected_signature', 'Signature SHA-512 webhook Midtrans tidak valid.');
    throw new InvoiceOrderUnauthorizedError('Signature SHA-512 webhook Midtrans tidak valid.', 'INVALID_SIGNATURE');
  }

  if (!invoice) {
    await logAudit('not-found', true, 'failed', `Invoice untuk order_id '${data.order_id}' tidak ditemukan.`);
    throw new InvoiceOrderNotFoundError(`Invoice untuk order_id '${data.order_id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
  }

  if (formatDecimalFixed(data.gross_amount) !== formatDecimalFixed(invoice.total_amount)) {
    const msg = `Nominal pembayaran tidak sesuai: diharapkan ${formatDecimalFixed(invoice.total_amount)}, diterima ${formatDecimalFixed(data.gross_amount)}.`;
    await logAudit('rej-amt', true, 'rejected_amount', msg);
    throw new InvoiceOrderUnprocessableError(msg, 'AMOUNT_MISMATCH');
  }

  // Idempotensi berbasis partial unique index uq_webhook_events_valid_tx_status (PRO-56 / PR #96)
  const alreadyProcessed = await prisma.webhook_events.findFirst({
    where: {
      midtrans_order_id: data.order_id,
      transaction_status: txStatus,
      signature_valid: true,
      processing_status: 'processed',
    },
    select: { id: true },
  });
  if (alreadyProcessed) {
    await logAudit('dup', true, 'ignored_duplicate', 'Duplicate webhook diabaikan secara idempoten.');
    return {
      processed: true,
      idempotent: true,
      paid: normalizeInvoiceStatus(invoice.status) === 'PAID',
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      tracking_code: invoice.tracking_code,
      order_created: false,
      ...buildOrderPayload(invoice.orders),
    };
  }

  const isPaidEvent = txStatus === 'settlement' || (txStatus === 'capture' && (!fraudStatus || fraudStatus === 'accept'));
  const paymentStatusDb = VALID_PAYMENT_STATUSES.has(txStatus) ? txStatus : 'failure';
  const now =
    data.settlement_time && Number.isFinite(Date.parse(data.settlement_time))
      ? new Date(data.settlement_time)
      : new Date();

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.invoices.findUnique({
        where: { id: invoice.id },
        include: { invoice_items: true, orders: true },
      });
      if (!locked) {
        throw new InvoiceOrderNotFoundError(`Invoice '${invoice.id}' tidak ditemukan.`, 'INVOICE_NOT_FOUND');
      }

      if (payment) {
        await tx.payments.update({
          where: { id: payment.id },
          data: {
            status: paymentStatusDb,
            fraud_status: fraudStatus,
            payment_type: data.payment_type ?? payment.payment_type,
            ...(data.transaction_id && !payment.transaction_id ? { transaction_id: data.transaction_id } : {}),
            ...(isPaidEvent ? { paid_at: now } : {}),
            updated_at: now,
          },
        });
      }

      await tx.webhook_events.create({
        data: {
          ...baseAudit,
          invoice_id: locked.id,
          event_key: buildEventKey(data.order_id, txStatus, data.transaction_id),
          signature_valid: true,
          processing_status: 'processed',
          processed_at: now,
        },
      });

      if (!isPaidEvent) {
        return {
          processed: true,
          idempotent: false,
          paid: false,
          invoice_id: locked.id,
          invoice_number: locked.invoice_number,
          tracking_code: locked.tracking_code,
          order_created: false,
        };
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
          ...buildOrderPayload(locked.orders),
        };
      }

      const orderNumber = await generateOrderNumber(tx);
      const createdOrder = await tx.orders.create({
        data: {
          order_number: orderNumber,
          customer_id: locked.customer_id,
          partner_id: locked.partner_id,
          status: 'NEW',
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
        ...buildOrderPayload(createdOrder),
      };
    });
  } catch (err) {
    // Tangani race condition pada partial unique index uq_webhook_events_valid_tx_status secara idempoten
    if (isUniqueError(err)) {
      const latest = await prisma.invoices.findUnique({ where: { id: invoice.id }, include: { orders: true } });
      return {
        processed: true,
        idempotent: true,
        paid: latest ? normalizeInvoiceStatus(latest.status) === 'PAID' : false,
        invoice_id: invoice.id,
        invoice_number: invoice.invoice_number,
        tracking_code: invoice.tracking_code,
        order_created: false,
        ...buildOrderPayload(latest?.orders),
      };
    }
    throw err;
  }
}
