import { randomBytes } from 'node:crypto';
import { prisma } from '../prisma';
import {
  computeDefaultInvoiceDueDate,
  getTodayWibIsoDate,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
  normalizeOrderStatus,
} from '../invoice-order-helpers';
import {
  formatDateOnlyIso,
  formatDecimalFixed,
  InvoiceOrderNotFoundError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
  resolvePartnerMeta,
  TRACKING_CODE_REGEX,
} from './invoice-order.schema';

export {
  computeMidtransSignature,
  verifyMidtransSignature,
  handleMidtransWebhook,
} from './midtrans-webhook.service';

const DEV_MIDTRANS_FALLBACK_KEY = 'araya-midtrans-dev-server-key';
const SNAP_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

// BR-10 & NFR-02: dilarang mengambil atau mengembalikan PII pelanggan (nama, nomor WA, email, alamat)
const TRACKING_INVOICE_INCLUDE = {
  partner_profiles: { select: { partner_id: true, tipe_usaha: true, nama_usaha: true } },
  orders: {
    select: {
      id: true,
      order_number: true,
      status: true,
      created_at: true,
      status_updated_at: true,
    },
  },
} as const;

/**
 * Pelacakan pesanan/invoice via kode lacak 8 digit (PRD v4.2 / BR-10 / NFR-02):
 * Hanya mengembalikan ringkasan non-PII (status invoice, status order, waktu perubahan terakhir).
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
  const partnerMeta = resolvePartnerMeta(
    invoice.partner_id,
    invoice.partner_profiles?.tipe_usaha,
    invoice.partner_profiles?.nama_usaha
  );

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
    partner: {
      partner_id: invoice.partner_id,
      nama_usaha: partnerMeta.partner_name,
      kategori: partnerMeta.partner_category,
    },
    order: invoice.orders
      ? {
          id: invoice.orders.id,
          order_number: invoice.orders.order_number,
          status: normalizeOrderStatus(invoice.orders.status),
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
 * Inisiasi atau reuse sesi pembayaran Midtrans Snap pada tabel payments (1:N, PRO-56 / UC-07):
 * - Tetap diperbolehkan meski lewat jatuh tempo selama invoice berstatus Belum lunas (BR-07).
 * - Mengembalikan sesi pending yang belum kedaluwarsa jika ada; retry baru menyimpan baris payments terpisah.
 * - Menolak invoice Lunas dengan 422 INVOICE_ALREADY_PAID.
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
    throw new InvoiceOrderUnprocessableError('Invoice ini sudah lunas dan tidak perlu dibayar lagi.', 'INVOICE_ALREADY_PAID');
  }

  const now = new Date();
  const grossAmountStr = formatDecimalFixed(invoice.total_amount);

  // Reuse sesi pending aktif yang belum kedaluwarsa agar tidak membuat sesi Snap ganda
  const existingPending = await prisma.payments.findFirst({
    where: {
      invoice_id: invoice.id,
      status: 'pending',
      snap_token: { not: null },
      redirect_url: { not: null },
      OR: [{ expired_at: null }, { expired_at: { gt: now } }],
    },
    orderBy: { created_at: 'desc' },
  });

  if (existingPending && existingPending.snap_token && existingPending.redirect_url) {
    return {
      payment_id: existingPending.id,
      tracking_code: invoice.tracking_code,
      invoice_number: invoice.invoice_number,
      midtrans_order_id: existingPending.midtrans_order_id,
      gross_amount: grossAmountStr,
      snap_token: existingPending.snap_token,
      payment_url: existingPending.redirect_url,
      redirect_url: existingPending.redirect_url,
      reused: true,
      mode: existingPending.snap_token.startsWith('snap_dev_') ? ('sandbox_stub' as const) : ('midtrans' as const),
    };
  }

  const midtransOrderId = `${invoice.invoice_number}-${randomBytes(4).toString('hex')}`.slice(0, 60);
  const grossAmountNumber = Math.round(Number(invoice.total_amount));
  const configuredKey = options.serverKey ?? process.env.MIDTRANS_SERVER_KEY;
  const isProd = options.isProduction ?? process.env.MIDTRANS_IS_PRODUCTION === 'true';

  let snapToken = '';
  let redirectUrl = '';
  let mode: 'midtrans' | 'sandbox_stub' = 'sandbox_stub';

  if (configuredKey && configuredKey.trim() && configuredKey !== DEV_MIDTRANS_FALLBACK_KEY) {
    const endpoint = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const authToken = Buffer.from(`${configuredKey.trim()}:`).toString('base64');
    const fetchFn = options.fetchImpl ?? fetch;
    const finishBaseUrl = (
      process.env.M5_TRACK_FINISH_URL || 'https://frontend-modul5-ppl.vercel.app/track'
    )
      .trim()
      .replace(/\/+$/, '');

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
        callbacks: {
          finish: `${finishBaseUrl}/${invoice.tracking_code}`,
        },
      }),
    });

    const json = (await res.json().catch(() => null)) as { token?: string; redirect_url?: string } | null;
    if (!res.ok || !json?.token || !json?.redirect_url) {
      throw new Error(`Midtrans Snap gagal membuat sesi pembayaran (HTTP ${res.status}).`);
    }
    snapToken = json.token;
    redirectUrl = json.redirect_url;
    mode = 'midtrans';
  } else {
    snapToken = `snap_dev_${randomBytes(12).toString('hex')}`;
    redirectUrl = `https://app.sandbox.midtrans.com/snap/v4/redirection/${snapToken}`;
  }

  const expiredAt = new Date(now.getTime() + SNAP_SESSION_TTL_MS);
  const createdPayment = await prisma.$transaction(async (tx) => {
    const paymentRow = await tx.payments.create({
      data: {
        invoice_id: invoice.id,
        provider: 'midtrans',
        midtrans_order_id: midtransOrderId,
        amount: invoice.total_amount,
        status: 'pending',
        snap_token: snapToken,
        redirect_url: redirectUrl,
        expired_at: expiredAt,
      },
    });
    await tx.invoices.update({
      where: { id: invoice.id },
      data: { snap_token: snapToken, updated_at: now },
    });
    return paymentRow;
  });

  return {
    payment_id: createdPayment.id,
    tracking_code: invoice.tracking_code,
    invoice_number: invoice.invoice_number,
    midtrans_order_id: midtransOrderId,
    gross_amount: grossAmountStr,
    snap_token: snapToken,
    payment_url: redirectUrl,
    redirect_url: redirectUrl,
    reused: false,
    mode,
  };
}
