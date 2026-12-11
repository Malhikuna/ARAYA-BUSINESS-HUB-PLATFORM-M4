import { randomInt } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client';

export const PARTNER_JASA_ID = '00000000-0000-0000-0000-000000000001';
export const PARTNER_PRODUK_ID = '00000000-0000-0000-0000-000000000002';
export const PARTNER_UNVERIFIED_ID = '00000000-0000-0000-0000-000000000003';

export const USER_PARTNER_JASA_ID = '10000000-0000-0000-0000-000000000001';
export const USER_PARTNER_PRODUK_ID = '10000000-0000-0000-0000-000000000002';
export const USER_PARTNER_UNVERIFIED_ID = '10000000-0000-0000-0000-000000000003';
export const CUSTOMER_M1_USER_ID = '20000000-0000-0000-0000-000000000017';
export const SERVICE_REQUEST_BARU_ID = '30000000-0000-0000-0000-000000000001';
export const SERVICE_REQUEST_QUOTED_ID = '30000000-0000-0000-0000-000000000002';

export const SEED_PARTNER_PROFILES = [
  {
    partner_id: PARTNER_JASA_ID,
    user_id: USER_PARTNER_JASA_ID,
    nama_usaha: 'Studio Kreasi Mandiri',
    tipe_usaha: 'jasa',
    is_verified: true,
  },
  {
    partner_id: PARTNER_PRODUK_ID,
    user_id: USER_PARTNER_PRODUK_ID,
    nama_usaha: 'Mitra Retail Nusantara',
    tipe_usaha: 'produk',
    is_verified: true,
  },
  {
    partner_id: PARTNER_UNVERIFIED_ID,
    user_id: USER_PARTNER_UNVERIFIED_ID,
    nama_usaha: 'Toko Menunggu Verifikasi',
    tipe_usaha: 'produk',
    is_verified: false,
  },
];

export function buildSeedServiceRequests(dudiCustomerId: string | null) {
  return [
    {
      id: SERVICE_REQUEST_BARU_ID,
      request_number: 'PMT-202611-0001',
      partner_id: PARTNER_JASA_ID,
      customer_id: dudiCustomerId,
      customer_name: 'Dudi Santoso',
      customer_email: 'dudi.santoso@gmail.com',
      customer_phone: '+6281711223344',
      title: 'Permintaan Konsultasi Transformasi Digital UMKM',
      description: 'Mohon penawaran pendampingan digitalisasi operasional selama 1 kuartal.',
      status: 'baru',
    },
    {
      id: SERVICE_REQUEST_QUOTED_ID,
      request_number: 'PMT-202611-0002',
      partner_id: PARTNER_JASA_ID,
      customer_id: dudiCustomerId,
      customer_name: 'Dudi Santoso',
      customer_email: 'dudi.santoso@gmail.com',
      customer_phone: '+6281711223344',
      title: 'Permintaan Audit Keamanan Sistem Internal',
      description: 'Permintaan jasa audit kesiapan keamanan aplikasi sebelum rilis produksi.',
      status: 'sudah_ditawarkan',
    },
  ];
}

const SAMPLE_PAYMENT_INVOICE_NUMBERS = [
  'INV-202601-0001',
  'INV-202609-0006',
  'INV-202611-0106',
  'INV-202611-0107',
];

/**
 * Helper seeder untuk menyinkronkan data sesi pembayaran Midtrans Snap (payments)
 * dan log audit webhook (webhook_events) tanpa menggunakan konversi float JS.
 */
export function createRandomTrackingCodeGenerator(existingCodes: Iterable<string>): () => string {
  const used = new Set<string>(existingCodes);
  return () => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
      if (!used.has(code)) {
        used.add(code);
        return code;
      }
    }
    throw new Error('Gagal menghasilkan kode lacak acak 8 digit unik untuk seed.');
  };
}

export async function seedPaymentsAndWebhookEvents(prisma: PrismaClient): Promise<number> {
  const seededInvoices = await prisma.invoices.findMany({
    where: {
      invoice_number: {
        in: SAMPLE_PAYMENT_INVOICE_NUMBERS,
      },
    },
  });

  for (const inv of seededInvoices) {
    const isPaid = inv.status === 'PAID' || inv.status === 'lunas';
    const midtransOrderId = `${inv.invoice_number}-S1`;
    const txId = `mid-tx-${inv.invoice_number.toLowerCase()}`;
    const paymentStatus = isPaid ? 'settlement' : 'pending';
    const paymentType = isPaid ? inv.payment_method || 'qris' : 'qris';
    const grossAmountStr = inv.total_amount.toFixed(2);

    const payment = await prisma.payments.upsert({
      where: { midtrans_order_id: midtransOrderId },
      update: {
        status: paymentStatus,
        fraud_status: isPaid ? 'accept' : null,
        payment_type: paymentType,
        paid_at: inv.paid_at,
        updated_at: new Date(),
      },
      create: {
        invoice_id: inv.id,
        provider: 'midtrans',
        midtrans_order_id: midtransOrderId,
        transaction_id: txId,
        amount: inv.total_amount,
        status: paymentStatus,
        fraud_status: isPaid ? 'accept' : null,
        payment_type: paymentType,
        snap_token: `snap-dev-${inv.invoice_number.toLowerCase()}`,
        redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/snap-dev-${inv.invoice_number.toLowerCase()}`,
        paid_at: inv.paid_at,
      },
    });

    if (isPaid) {
      const eventKey = `${txId}:settlement`;
      await prisma.webhook_events.upsert({
        where: { event_key: eventKey },
        update: {
          processing_status: 'processed',
          signature_valid: true,
        },
        create: {
          event_key: eventKey,
          provider: 'midtrans',
          invoice_id: inv.id,
          payment_id: payment.id,
          midtrans_order_id: midtransOrderId,
          transaction_id: txId,
          transaction_status: 'settlement',
          fraud_status: 'accept',
          status_code: '200',
          gross_amount: grossAmountStr,
          payment_type: paymentType,
          signature_key: '0'.repeat(128),
          signature_valid: true,
          processing_status: 'processed',
          raw_payload: {
            transaction_id: txId,
            order_id: midtransOrderId,
            transaction_status: 'settlement',
            fraud_status: 'accept',
            status_code: '200',
            gross_amount: grossAmountStr,
            payment_type: paymentType,
          },
          processed_at: inv.paid_at || new Date(),
        },
      });
    }
  }

  return seededInvoices.length;
}
