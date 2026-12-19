import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateQuotationTotals, createQuotationSchema } from '../../src/lib/services/quotation.service';
import { prisma } from '../../src/lib/prisma';
import { GET as getQuotationsHandler, POST as createQuotationHandler } from '../../src/app/api/m4/v1/quotations/route';
import { GET as getQuotationByIdHandler } from '../../src/app/api/m4/v1/quotations/[id]/route';
import { PATCH as updateQuotationStatusHandler } from '../../src/app/api/m4/v1/quotations/[id]/status/route';

describe('Quotation API & Status Workflow Test Suite (M4-US1 / PRO-49)', () => {
  describe('1. Financial Calculation (Round-Half-Up & Non-Float)', () => {
    it('harus menghitung subtotal, diskon, PPN 11%, dan total akhir dengan presisi 2 desimal', () => {
      const items = [
        {
          quantity: 2,
          unit_price: 1500000,
          discount_amount: 0,
          tax_rate: 11, // PPN 11%
        },
        {
          quantity: 1,
          unit_price: 750000,
          discount_amount: 50000,
          tax_rate: 11,
        },
      ];

      const result = calculateQuotationTotals(items);

      // Item 1: 2 * 1.500.000 = 3.000.000, tax 11% = 330.000, total = 3.330.000
      // Item 2: 1 * 750.000 = 750.000, disc = 50.000, net = 700.000, tax 11% = 77.000, total = 777.000
      // Subtotal: 3.750.000
      // Diskon: 50.000
      // PPN Total: 407.000
      // Grand Total: 4.107.000
      assert.equal(result.subtotal, 3750000);
      assert.equal(result.discount_amount, 50000);
      assert.equal(result.tax_amount, 407000);
      assert.equal(result.total_amount, 4107000);
    });

    it('harus memvalidasi bahwa array items wajib minimal 1 item dan service_request_id wajib diisi (PRD §6.2)', () => {
      const parsed = createQuotationSchema.safeParse({
        service_request_id: '00000000-0000-4000-8000-000000000001',
        customer_id: '00000000-0000-0000-0000-000000000001',
        items: [],
      });

      assert.equal(parsed.success, false);
      if (!parsed.success) {
        assert.ok(parsed.error.issues.some((i) => i.message.includes('tidak boleh kosong')));
      }

      const missingReq = createQuotationSchema.safeParse({
        customer_id: '00000000-0000-0000-0000-000000000001',
        items: [{ product_service_id: 'a0000000-0000-4000-8000-000000000001', quantity: 1, unit_price: 100000 }],
      });
      assert.equal(missingReq.success, false);
    });
  });

  describe('2. HTTP Route Handlers', () => {
    it('POST /api/m4/v1/quotations harus menolak request tanpa item (422)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          customer_id: '00000000-0000-0000-0000-000000000001',
          items: [],
        }),
      });

      const res = await createQuotationHandler(req);
      assert.equal(res.status, 400); // Zod array min(1) validation error
    });

    it('POST /api/m4/v1/quotations harus menolak item dengan product_service_id yang tidak terdaftar (400)', async () => {
      const customer = await prisma.customers.findFirst();
      assert.ok(customer, 'Customer seeder harus ada');

      const req = new Request('http://localhost:3000/api/m4/v1/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          service_request_id: '00000000-0000-4000-8000-000000000099',
          customer_id: customer.id,
          items: [
            {
              product_service_id: 'a0000000-0000-4000-8000-000000000099',
              quantity: 1,
              unit_price: 100000,
            },
          ],
        }),
      });

      const res = await createQuotationHandler(req);
      assert.equal(res.status, 400);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
      assert.ok(json.error.fields?.product_service_id);
    });

    it('POST /api/m4/v1/quotations harus berhasil membuat penawaran baru dengan nomor urut unik period bulanan (201)', async () => {
      const [customer, serviceItem] = await Promise.all([
        prisma.customers.findFirst(),
        prisma.products_services.findFirst({
          where: { type: 'SERVICE', is_active: true, partner_id: '00000000-0000-0000-0000-000000000001' },
        }),
      ]);

      assert.ok(customer, 'Customer seeder harus ada');
      assert.ok(serviceItem, 'Item Jasa aktif seeder harus ada');

      const suffix = String(Date.now()).slice(-6);
      const tempReq = await prisma.service_requests.create({
        data: {
          request_number: `PMT-TEST-${suffix}`,
          partner_id: '00000000-0000-0000-0000-000000000001',
          customer_id: customer.id,
          customer_name: customer.name,
          customer_email: customer.email || `qapi-${suffix}@example.com`,
          customer_phone: customer.phone,
          title: 'Permintaan Uji Nomor Urut Penawaran',
          status: 'baru',
        },
      });

      const req = new Request('http://localhost:3000/api/m4/v1/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          service_request_id: tempReq.id,
          customer_id: customer.id,
          notes: 'Penawaran uji coba otomatis',
          items: [
            {
              product_service_id: serviceItem.id,
              quantity: 2,
              unit_price: Number(serviceItem.price),
              discount_amount: 0,
              tax_rate: 11,
            },
          ],
        }),
      });

      const res = await createQuotationHandler(req);
      assert.equal(res.status, 201);

      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.data.id);
      // Format nomor unik harus PNW-YYYYMM-XXXX (contoh: PNW-202611-0001) agar tidak bentrok saat ganti bulan
      assert.match(json.data.quotation_number, /^PNW-\d{6}-\d{4}$/);
      assert.equal(json.data.status, 'draf');
      assert.equal(json.data.tax_amount, '0.00');
      assert.equal(json.data.quotation_items.length, 1);

      try {
        // Tidak boleh loncat langsung draf -> disetujui (422)
        const invalidJumpRes = await updateQuotationStatusHandler(
          new Request(`http://localhost:3000/api/m4/v1/quotations/${json.data.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
            body: JSON.stringify({ status: 'disetujui' }),
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
        assert.equal(invalidJumpRes.status, 422);

        // Uji alur status ketat v4.2: draf -> terkirim -> disetujui (status ditolak dihapus & ditolak 400)
        const patchSentRes = await updateQuotationStatusHandler(
          new Request(`http://localhost:3000/api/m4/v1/quotations/${json.data.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
            body: JSON.stringify({ status: 'terkirim' }),
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
        assert.equal(patchSentRes.status, 200);
        const sentJson = await patchSentRes.json();
        assert.equal(sentJson.data.status, 'terkirim');

        const rejectedRemovedRes = await updateQuotationStatusHandler(
          new Request(`http://localhost:3000/api/m4/v1/quotations/${json.data.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
            body: JSON.stringify({ status: 'ditolak' }),
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
        assert.equal(rejectedRemovedRes.status, 400);

        const patchApproveRes = await updateQuotationStatusHandler(
          new Request(`http://localhost:3000/api/m4/v1/quotations/${json.data.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
            body: JSON.stringify({ status: 'disetujui' }),
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
        assert.equal(patchApproveRes.status, 200);
        const patchJson = await patchApproveRes.json();
        assert.equal(patchJson.success, true);
        assert.equal(patchJson.data.status, 'disetujui');

        // Uji ambil detail quotation
        const getDetailReq = new Request(`http://localhost:3000/api/m4/v1/quotations/${json.data.id}`, {
          headers: { authorization: 'Bearer mock-partner-token' },
        });
        const getDetailRes = await getQuotationByIdHandler(getDetailReq, {
          params: Promise.resolve({ id: json.data.id }),
        });

        assert.equal(getDetailRes.status, 200);
        const detailJson = await getDetailRes.json();
        assert.equal(detailJson.data.id, json.data.id);
        assert.equal(detailJson.data.status, 'disetujui');
      } finally {
        await prisma.quotation_items.deleteMany({ where: { quotation_id: json.data.id } });
        await prisma.quotations.delete({ where: { id: json.data.id } }).catch(() => undefined);
        await prisma.service_requests.delete({ where: { id: tempReq.id } }).catch(() => undefined);
      }
    });

    it('GET /api/m4/v1/quotations harus mengembalikan daftar penawaran terpaginasi (200)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/quotations?page=1&limit=5', {
        headers: { authorization: 'Bearer mock-partner-token' },
      });
      const res = await getQuotationsHandler(req);

      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(Array.isArray(json.data));
      assert.ok(json.meta);
    });
  });
});
