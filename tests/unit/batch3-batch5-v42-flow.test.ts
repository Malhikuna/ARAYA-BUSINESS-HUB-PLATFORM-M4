import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import { resetRateLimitStore } from '../../src/lib/auth/rate-limit';
import { SEEDED_PARTNER_JASA_ID } from '../../src/lib/services/partner-directory';
import { computeMidtransSignature } from '../../src/lib/services/tracking-payment.service';
import { POST as createQuotationHandler } from '../../src/app/api/m4/v1/quotations/route';
import { PUT as updateQuotationHandler } from '../../src/app/api/m4/v1/quotations/[id]/route';
import { POST as sendQuotationWaHandler } from '../../src/app/api/m4/v1/quotations/[id]/send-whatsapp/route';
import { POST as approveQuotationHandler } from '../../src/app/api/m4/v1/quotations/[id]/approve/route';
import { POST as convertQuotationHandler } from '../../src/app/api/m4/v1/quotations/[id]/convert/route';
import { GET as listInvoicesHandler } from '../../src/app/api/m4/v1/invoices/route';
import { GET as getInvoiceHandler } from '../../src/app/api/m4/v1/invoices/[id]/route';
import { POST as sendInvoiceWaHandler } from '../../src/app/api/m4/v1/invoices/[id]/send/route';
import { GET as listOrdersHandler } from '../../src/app/api/m4/v1/orders/route';
import { GET as getOrderHandler } from '../../src/app/api/m4/v1/orders/[id]/route';
import { PATCH as updateOrderStatusHandler } from '../../src/app/api/m4/v1/orders/[id]/status/route';
import { GET as trackCodeHandler } from '../../src/app/api/m4/v1/track/[kode]/route';
import { POST as createTrackPaymentHandler } from '../../src/app/api/m4/v1/track/[kode]/payments/route';
import { POST as midtransWebhookHandler } from '../../src/app/api/m4/v1/webhooks/payments/midtrans/route';

const DEV_MIDTRANS_KEY = process.env.MIDTRANS_SERVER_KEY || 'araya-midtrans-dev-server-key';
const SERVICE_KEY = process.env.SERVICE_KEY || 'araya-m4-service-key-2026';

describe('Batch 3 + Batch 5 E2E Jasa, Lacak, Midtrans Webhook & BR-03 Suite (Local Docker 5433)', () => {
  it('menjalankan alur Jasa penuh v4.2: revisi Terkirim -> Draf, Tandai disetujui, Convert Invoice (tanpa Order), Lacak & Bayar (lewat jatuh tempo), Webhook SHA-512 -> Order Baru -> Diproses -> Selesai, serta blokir Admin 403', async () => {
    const serviceItem = await prisma.products_services.findFirst({
      where: { type: 'SERVICE', is_active: true, partner_id: SEEDED_PARTNER_JASA_ID },
    });
    assert.ok(serviceItem, 'Item Jasa aktif Partner Jasa wajib tersedia');
    const originalCatalogPrice = Number(serviceItem.price);

    const suffix = Date.now();
    const customer = await prisma.customers.create({
      data: {
        partner_id: SEEDED_PARTNER_JASA_ID,
        name: `Pelanggan V42 ${suffix}`,
        phone: `0813${String(suffix).slice(-8)}`,
      },
    });

    const serviceReq = await prisma.service_requests.create({
      data: {
        request_number: `PMT-V42-${String(suffix).slice(-5)}`,
        partner_id: SEEDED_PARTNER_JASA_ID,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_email: `v42-${suffix}@example.com`,
        customer_phone: customer.phone,
        title: 'Permintaan Uji Alur Jasa V42',
        status: 'baru',
      },
    });

    let quotationId: string | undefined;
    let invoiceId: string | undefined;
    let orderId: string | undefined;

    try {
      // 1. Buat penawaran Draf (harga nego berbeda dari katalog, PPN = 0)
      const negotiatedPrice = 1250000;
      const createRes = await createQuotationHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            service_request_id: serviceReq.id,
            customer_id: customer.id,
            notes: 'Penawaran negosiasi awal',
            items: [{ product_service_id: serviceItem.id, quantity: 2, unit_price: negotiatedPrice, tax_rate: 11 }],
          }),
        })
      );
      assert.equal(createRes.status, 201);
      const qJson = await createRes.json();
      quotationId = qJson.data.id;
      assert.equal(qJson.data.tax_amount, '0.00');
      assert.equal(qJson.data.total_amount, '2500000.00');

      // Harga katalog tidak ikut berubah
      const catalogAfter = await prisma.products_services.findUnique({ where: { id: serviceItem.id } });
      assert.equal(Number(catalogAfter?.price), originalCatalogPrice);

      // 2. Kirim ke WhatsApp -> Terkirim + sent_at terisi
      const waRes = await sendQuotationWaHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/send-whatsapp`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(waRes.status, 200);
      assert.equal((await waRes.json()).data.quotation.status, 'terkirim');

      // 3. Revisi saat Terkirim via PUT -> otomatis kembali ke Draf & sent_at = null
      const putRes = await updateQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            notes: 'Revisi harga final',
            items: [{ product_service_id: serviceItem.id, quantity: 2, unit_price: 1500000, tax_rate: 11 }],
          }),
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(putRes.status, 200);
      const putJson = await putRes.json();
      assert.equal(putJson.data.status, 'draf');
      assert.equal(putJson.data.sent_at, null);
      assert.equal(putJson.data.tax_amount, '0.00');
      assert.equal(putJson.data.total_amount, '3000000.00');

      // Convert saat belum Disetujui -> 422
      const earlyConvert = await convertQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/convert`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(earlyConvert.status, 422);

      // Kirim ulang WA -> Terkirim, lalu Partner Tandai disetujui -> Disetujui
      assert.equal(
        (
          await sendQuotationWaHandler(
            new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/send-whatsapp`, {
              method: 'POST',
              headers: { authorization: 'Bearer mock-partner-token' },
            }),
            { params: Promise.resolve({ id: quotationId! }) }
          )
        ).status,
        200
      );
      assert.equal(
        (
          await approveQuotationHandler(
            new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/approve`, {
              method: 'POST',
              headers: { authorization: 'Bearer mock-partner-token' },
            }),
            { params: Promise.resolve({ id: quotationId! }) }
          )
        ).status,
        200
      );

      // Revisi setelah Disetujui terkunci (422)
      const lockedPutRes = await updateQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ notes: 'Coba ubah yang sudah disetujui' }),
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(lockedPutRes.status, 422);

      // 4. Convert ke Invoice -> Belum lunas + kode lacak 8 digit + jatuh tempo +7 hari + BELUM ada Order
      const convertRes = await convertQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/convert`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(convertRes.status, 201);
      const invJson = await convertRes.json();
      invoiceId = invJson.data.id;
      const trackingCode: string = invJson.data.tracking_code;
      assert.match(invJson.data.invoice_number, /^INV-\d{6}-\d{4}$/);
      assert.match(trackingCode, /^\d{8}$/);
      assert.equal(invJson.data.status, 'belum_lunas');
      assert.equal(invJson.data.order_id, null);
      assert.equal(invJson.data.tax_amount, '0.00');
      assert.equal(invJson.data.total_amount, '3000000.00');

      // Duplikat convert ditolak 409
      const dupConvert = await convertQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/convert`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(dupConvert.status, 409);

      // Kirim WA Invoice -> menyertakan kode lacak 8 digit & mencatat sent_at
      const sendInvRes = await sendInvoiceWaHandler(
        new Request(`http://localhost:3000/api/m4/v1/invoices/${invoiceId}/send`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: invoiceId! }) }
      );
      assert.equal(sendInvRes.status, 200);
      const sendInvJson = await sendInvRes.json();
      assert.ok(sendInvJson.data.whatsapp_message.includes(trackingCode));
      assert.ok(sendInvJson.data.whatsapp_url.startsWith('https://wa.me/62'));

      // 5. Simulasi lewat jatuh tempo -> status tetap belum_lunas, is_overdue = true, tetap bisa bayar!
      resetRateLimitStore();
      await prisma.invoices.update({
        where: { id: invoiceId },
        data: { due_date: new Date('2025-01-01T00:00:00.000Z') },
      });

      const serviceTrackHeaders = { 'x-service-key': SERVICE_KEY, 'x-forwarded-for': '203.0.113.10' };
      const trackBeforeRes = await trackCodeHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${trackingCode}`, { headers: serviceTrackHeaders }),
        { params: Promise.resolve({ kode: trackingCode }) }
      );
      assert.equal(trackBeforeRes.status, 200);
      const trackBefore = (await trackBeforeRes.json()).data;
      assert.equal(trackBefore.invoice_status, 'belum_lunas');
      assert.equal(trackBefore.is_overdue, true);
      assert.equal(trackBefore.can_pay, true);
      assert.equal(trackBefore.order, null);
      assert.equal('customer' in trackBefore, false);
      assert.equal('shipping_address' in trackBefore, false);

      const payRes = await createTrackPaymentHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${trackingCode}/payments`, {
          method: 'POST',
          headers: serviceTrackHeaders,
        }),
        { params: Promise.resolve({ kode: trackingCode }) }
      );
      assert.equal(payRes.status, 201);
      const payData = (await payRes.json()).data;
      assert.ok(payData.midtrans_order_id);
      assert.ok(payData.snap_token);

      // 6. Webhook Midtrans (NFR-03 & PRO-56): signature palsu -> 401; settlement -> Lunas + Order DB 'NEW'
      const badWhRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_id: payData.midtrans_order_id,
            status_code: '200',
            gross_amount: '3000000.00',
            signature_key: 'invalid-signature',
            transaction_status: 'settlement',
          }),
        })
      );
      assert.equal(badWhRes.status, 401);

      const validSig = computeMidtransSignature(payData.midtrans_order_id, '200', '3000000.00', DEV_MIDTRANS_KEY);
      const validWhPayload = {
        order_id: payData.midtrans_order_id,
        transaction_id: `tx-${Date.now()}`,
        status_code: '200',
        gross_amount: '3000000.00',
        signature_key: validSig,
        transaction_status: 'settlement',
        payment_type: 'qris',
      };
      const whRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validWhPayload),
        })
      );
      assert.equal(whRes.status, 200);
      const whData = (await whRes.json()).data;
      assert.equal(whData.paid, true);
      assert.equal(whData.order_created, true);
      assert.equal(whData.order_status, 'baru');
      orderId = whData.order_id;
      assert.equal((await prisma.orders.findUnique({ where: { id: orderId } }))?.status, 'NEW');

      const replayRes = await midtransWebhookHandler(
        new Request('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validWhPayload),
        })
      );
      assert.equal(replayRes.status, 200);
      const replayData = (await replayRes.json()).data;
      assert.equal(replayData.idempotent, true);
      assert.equal(replayData.order_created, false);
      assert.equal(replayData.order_id, orderId);

      // Bayar ulang setelah Lunas ditolak 422 INVOICE_ALREADY_PAID
      const repayRes = await createTrackPaymentHandler(
        new Request(`http://localhost:3000/api/m4/v1/track/${trackingCode}/payments`, {
          method: 'POST',
          headers: serviceTrackHeaders,
        }),
        { params: Promise.resolve({ kode: trackingCode }) }
      );
      assert.equal(repayRes.status, 422);
      assert.equal((await repayRes.json()).error.code, 'INVOICE_ALREADY_PAID');
      resetRateLimitStore();

      // 7. Order BR-09: baru -> diproses -> selesai (loncat baru->selesai & ubah selesai ditolak 422)
      const skipRes = await updateOrderStatusHandler(
        new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ status: 'selesai' }),
        }),
        { params: Promise.resolve({ id: orderId! }) }
      );
      assert.equal(skipRes.status, 422);

      const processRes = await updateOrderStatusHandler(
        new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ status: 'diproses' }),
        }),
        { params: Promise.resolve({ id: orderId! }) }
      );
      assert.equal(processRes.status, 200);
      assert.equal((await processRes.json()).data.status, 'diproses');

      const completeRes = await updateOrderStatusHandler(
        new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ status: 'selesai' }),
        }),
        { params: Promise.resolve({ id: orderId! }) }
      );
      assert.equal(completeRes.status, 200);
      assert.equal((await completeRes.json()).data.status, 'selesai');

      const lockAfterDoneRes = await updateOrderStatusHandler(
        new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ status: 'diproses' }),
        }),
        { params: Promise.resolve({ id: orderId! }) }
      );
      assert.equal(lockAfterDoneRes.status, 422);

      // 8. BR-03: Admin ditolak 403 pada seluruh endpoint transaksi
      const adminHeaders = { authorization: 'Bearer mock-admin-token', 'Content-Type': 'application/json' };
      assert.equal((await listInvoicesHandler(new Request('http://localhost:3000/api/m4/v1/invoices', { headers: adminHeaders }))).status, 403);
      assert.equal((await getInvoiceHandler(new Request(`http://localhost:3000/api/m4/v1/invoices/${invoiceId}`, { headers: adminHeaders }), { params: Promise.resolve({ id: invoiceId! }) })).status, 403);
      assert.equal((await sendInvoiceWaHandler(new Request(`http://localhost:3000/api/m4/v1/invoices/${invoiceId}/send`, { method: 'POST', headers: adminHeaders }), { params: Promise.resolve({ id: invoiceId! }) })).status, 403);
      assert.equal((await listOrdersHandler(new Request('http://localhost:3000/api/m4/v1/orders', { headers: adminHeaders }))).status, 403);
      assert.equal((await getOrderHandler(new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}`, { headers: adminHeaders }), { params: Promise.resolve({ id: orderId! }) })).status, 403);
      assert.equal((await updateOrderStatusHandler(new Request(`http://localhost:3000/api/m4/v1/orders/${orderId}/status`, { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'diproses' }) }), { params: Promise.resolve({ id: orderId! }) })).status, 403);
      assert.equal((await convertQuotationHandler(new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/convert`, { method: 'POST', headers: adminHeaders }), { params: Promise.resolve({ id: quotationId! }) })).status, 403);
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
      if (quotationId) {
        await prisma.quotation_items.deleteMany({ where: { quotation_id: quotationId } });
        await prisma.quotations.delete({ where: { id: quotationId } }).catch(() => undefined);
      }
      await prisma.service_requests.delete({ where: { id: serviceReq.id } }).catch(() => undefined);
      await prisma.customers.delete({ where: { id: customer.id } }).catch(() => undefined);
    }
  });
});
