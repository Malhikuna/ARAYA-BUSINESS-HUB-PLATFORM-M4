import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import { resetRateLimitStore } from '../../src/lib/auth/rate-limit';
import { SEEDED_PARTNER_PRODUK_ID } from '../../src/lib/services/partner-directory';
import { computeMidtransSignature } from '../../src/lib/services/tracking-payment.service';
import { GET as trackCodeHandler } from '../../src/app/api/m4/v1/track/[kode]/route';
import { POST as createTrackPaymentHandler } from '../../src/app/api/m4/v1/track/[kode]/payments/route';
import { POST as midtransWebhookHandler } from '../../src/app/api/m4/v1/webhooks/payments/midtrans/route';
import { POST as checkoutHandler } from '../../src/app/api/m4/v1/checkouts/route';

const SERVICE_KEY = process.env.SERVICE_KEY || 'araya-m4-service-key-2026';
const DEV_MIDTRANS_KEY = process.env.MIDTRANS_SERVER_KEY || 'araya-midtrans-dev-server-key';

describe('Tracking Security (NFR-02) & PRO-56 Payments/Webhook Audit Suite', () => {
  it('menegakkan X-Service-Key, rate-limit 429, bebas PII, reuse & retry payments 1:N, serta audit webhook_events', async () => {
    resetRateLimitStore();
    const suffix = Date.now();
    const product = await prisma.products_services.create({
      data: {
        sku: `PRD-TRK-${suffix}`,
        name: 'Produk Uji Tracking PRO-56',
        type: 'PRODUCT',
        unit: 'Unit',
        stock: 10,
        price: 250000,
        is_active: true,
        partner_id: SEEDED_PARTNER_PRODUK_ID,
      },
    });

    let invoiceId: string | undefined;
    let customerId: string | undefined;
    let orderId: string | undefined;
    try {
      const chkRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkouts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-service-key': SERVICE_KEY },
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            customer_name: 'Pelanggan Rahasia PII',
            customer_phone: `0816${String(suffix).slice(-8)}`,
            shipping_address: 'Jl. Rahasia No. 99, Bandung',
            items: [{ product_service_id: product.id, quantity: 2 }],
          }),
        })
      );
      assert.equal(chkRes.status, 201);
      const inv = (await chkRes.json()).data;
      invoiceId = inv.id;
      customerId = inv.customer_id;
      const code: string = inv.tracking_code;

      // 1. Auth guard pada /track/[kode] & /payments
      const noKey = await trackCodeHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${code}`),
        { params: Promise.resolve({ kode: code }) }
      );
      assert.equal(noKey.status, 401);

      const jwtDenied = await trackCodeHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${code}`, {
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ kode: code }) }
      );
      assert.equal(jwtDenied.status, 403);

      const m5Headers = { 'x-service-key': SERVICE_KEY, 'x-forwarded-for': '198.51.100.77' };
      const trackRes = await trackCodeHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${code}`, { headers: m5Headers }),
        { params: Promise.resolve({ kode: code }) }
      );
      assert.equal(trackRes.status, 200);
      const trackData = (await trackRes.json()).data;
      assert.equal('customer' in trackData, false);
      assert.equal('shipping_address' in trackData, false);

      // 2. Reuse sesi payments pending aktif, lalu retry setelah expired (1:N)
      const p1 = await (
        await createTrackPaymentHandler(
          new Request(`http://localhost:3000/api/m4/v1/track/${code}/payments`, { method: 'POST', headers: m5Headers }),
          { params: Promise.resolve({ kode: code }) }
        )
      ).json();
      assert.equal(p1.data.reused, false);

      const pReuse = await (
        await createTrackPaymentHandler(
          new Request(`http://localhost:3000/api/m4/v1/track/${code}/payments`, { method: 'POST', headers: m5Headers }),
          { params: Promise.resolve({ kode: code }) }
        )
      ).json();
      assert.equal(pReuse.data.reused, true);
      assert.equal(pReuse.data.midtrans_order_id, p1.data.midtrans_order_id);

      await prisma.payments.update({
        where: { midtrans_order_id: p1.data.midtrans_order_id },
        data: { expired_at: new Date('2025-01-01T00:00:00.000Z') },
      });
      const p2 = await (
        await createTrackPaymentHandler(
          new Request(`http://localhost:3000/api/m4/v1/track/${code}/payments`, { method: 'POST', headers: m5Headers }),
          { params: Promise.resolve({ kode: code }) }
        )
      ).json();
      assert.equal(p2.data.reused, false);
      assert.notEqual(p2.data.midtrans_order_id, p1.data.midtrans_order_id);

      // 3. Audit webhook_events: rejected_signature (401) & rejected_amount (422)
      const badSigRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: p1.data.midtrans_order_id,
            status_code: '200',
            gross_amount: '500000.00',
            signature_key: 'bad-sig',
            transaction_status: 'settlement',
          }),
        })
      );
      assert.equal(badSigRes.status, 401);

      const wrongAmtSig = computeMidtransSignature(p1.data.midtrans_order_id, '200', '1000.00', DEV_MIDTRANS_KEY);
      const badAmtRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: p1.data.midtrans_order_id,
            status_code: '200',
            gross_amount: '1000.00',
            signature_key: wrongAmtSig,
            transaction_status: 'settlement',
          }),
        })
      );
      assert.equal(badAmtRes.status, 422);

      // 4. Late webhook pada sesi p1 (meski p2 sudah dibuat) tetap sukses & catat payments + webhook_events
      const okSig = computeMidtransSignature(p1.data.midtrans_order_id, '200', '500000.00', DEV_MIDTRANS_KEY);
      const okWhRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: p1.data.midtrans_order_id,
            transaction_id: `tx-pro56-${suffix}`,
            status_code: '200',
            gross_amount: '500000.00',
            signature_key: okSig,
            transaction_status: 'settlement',
            payment_type: 'qris',
          }),
        })
      );
      assert.equal(okWhRes.status, 200);
      const okWhData = (await okWhRes.json()).data;
      orderId = okWhData.order_id;
      assert.equal(okWhData.paid, true);
      assert.equal(okWhData.order_status, 'baru');

      const audits = await prisma.webhook_events.findMany({ where: { invoice_id: invoiceId } });
      assert.ok(audits.some((a) => a.processing_status === 'rejected_signature' && a.signature_valid === false));
      assert.ok(audits.some((a) => a.processing_status === 'rejected_amount' && a.signature_valid === true));
      assert.ok(audits.some((a) => a.processing_status === 'processed' && a.signature_valid === true));

      const p1Row = await prisma.payments.findUnique({ where: { midtrans_order_id: p1.data.midtrans_order_id } });
      assert.equal(p1Row?.status, 'settlement');

      // 5. Rate limit 429 TOO_MANY_REQUESTS pada percobaan ke-21
      for (let i = 0; i < 19; i++) {
        const res = await trackCodeHandler(
          new Request(`http://localhost:3000/api/m4/v1/track/${code}`, { headers: m5Headers }),
          { params: Promise.resolve({ kode: code }) }
        );
        assert.equal(res.status, 200);
      }
      const throttled = await trackCodeHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${code}`, { headers: m5Headers }),
        { params: Promise.resolve({ kode: code }) }
      );
      assert.equal(throttled.status, 429);
      assert.equal((await throttled.json()).error.code, 'TOO_MANY_REQUESTS');
      assert.ok(Number(throttled.headers.get('retry-after')) >= 1);
      resetRateLimitStore();
    } finally {
      if (invoiceId) {
        await prisma.webhook_events.deleteMany({ where: { invoice_id: invoiceId } });
        await prisma.payments.deleteMany({ where: { invoice_id: invoiceId } });
        await prisma.invoice_items.deleteMany({ where: { invoice_id: invoiceId } });
        await prisma.invoices.delete({ where: { id: invoiceId } }).catch(() => undefined);
      }
      if (orderId) {
        await prisma.order_items.deleteMany({ where: { order_id: orderId } });
        await prisma.orders.delete({ where: { id: orderId } }).catch(() => undefined);
      }
      if (customerId) await prisma.customers.delete({ where: { id: customerId } }).catch(() => undefined);
      await prisma.products_services.delete({ where: { id: product.id } }).catch(() => undefined);
    }
  });
});
