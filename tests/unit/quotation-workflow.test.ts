import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import { SEEDED_PARTNER_JASA_ID } from '../../src/lib/services/partner-profile.service';
import { GET as getQuotationsHandler, POST as createQuotationHandler } from '../../src/app/api/m4/v1/quotations/route';
import { GET as getQuotationByIdHandler, PUT as updateQuotationHandler } from '../../src/app/api/m4/v1/quotations/[id]/route';
import { GET as getQuotationPdfHandler } from '../../src/app/api/m4/v1/quotations/[id]/pdf/route';
import { POST as sendQuotationCanonicalHandler } from '../../src/app/api/m4/v1/quotations/[id]/send/route';
import { PATCH as updateQuotationStatusHandler } from '../../src/app/api/m4/v1/quotations/[id]/status/route';
import { POST as sendWhatsAppHandler } from '../../src/app/api/m4/v1/quotations/[id]/send-whatsapp/route';
import { POST as approveQuotationHandler } from '../../src/app/api/m4/v1/quotations/[id]/approve/route';
import { POST as convertQuotationHandler } from '../../src/app/api/v1/quotations/[id]/convert/route';
import { getAllowedRolesForPath, isPermissionAuthorized, isRoleAuthorized } from '../../src/lib/auth/rbac';
import { normalizeWhatsAppNumberTo62 } from '../../src/lib/services/quotation-workflow';

describe('Quotation SRS Lifecycle, Prefill, WhatsApp & Customer Approve Suite (PRO-307)', () => {
  it('harus menormalkan format nomor WhatsApp (08, +62, 8...) ke awalan 62, menolak tanggal invalid, dan menolak status uppercase legacy', async () => {
    assert.equal(normalizeWhatsAppNumberTo62('0812-3456-7890'), '6281234567890');
    assert.equal(normalizeWhatsAppNumberTo62('+62 813-0000-1111'), '6281300001111');
    assert.equal(normalizeWhatsAppNumberTo62('81234567890'), '6281234567890');

    const serviceItem = await prisma.products_services.findFirst({
      where: { type: 'SERVICE', is_active: true, partner_id: SEEDED_PARTNER_JASA_ID },
    });
    const customer = await prisma.customers.findFirst();
    assert.ok(serviceItem && customer);

    const invalidDateRes = await createQuotationHandler(
      new Request('http://localhost:3000/api/m4/v1/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          customer_id: customer.id,
          quotation_date: 'bukan-tanggal',
          items: [{ product_service_id: serviceItem.id, quantity: 1, unit_price: 50000 }],
        }),
      })
    );
    assert.equal(invalidDateRes.status, 400);

    // RBAC & permission check: Admin & Customer ditolak pada /convert (BR-03 & v4.2)
    const convertAllowedRoles = getAllowedRolesForPath('/api/v1/quotations/Q-1/convert');
    assert.equal(isRoleAuthorized('Customer', convertAllowedRoles), false);
    assert.equal(isRoleAuthorized('Admin', convertAllowedRoles), false);
    assert.equal(isRoleAuthorized('Partner', convertAllowedRoles), true);
    assert.equal(
      isPermissionAuthorized(
        { is_super_admin: false, permissions: ['m4.quotations.read'], role: 'Partner' },
        '/api/v1/quotations/Q-1/convert',
        'POST'
      ),
      false
    );
    const convertDeniedRes = await convertQuotationHandler(
      new Request('http://localhost:3000/api/v1/quotations/Q-1/convert', {
        method: 'POST',
        headers: { authorization: 'Bearer mock-admin-token' },
      }),
      { params: Promise.resolve({ id: 'Q-1' }) }
    );
    assert.equal(convertDeniedRes.status, 403);

    const legacyRes = await createQuotationHandler(
      new Request('http://localhost:3000/api/m4/v1/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          customer_id: customer.id,
          status: 'PENDING_APPROVAL',
          items: [{ product_service_id: serviceItem.id, quantity: 1, unit_price: 50000 }],
        }),
      })
    );
    assert.equal(legacyRes.status, 400);

    const existingQuotation = await prisma.quotations.findFirst({
      where: { partner_id: SEEDED_PARTNER_JASA_ID },
    });
    if (existingQuotation) {
      const legacyPatch = await updateQuotationStatusHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${existingQuotation.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ status: 'APPROVED' }),
        }),
        { params: Promise.resolve({ id: existingQuotation.id }) }
      );
      assert.equal(legacyPatch.status, 400);
    }
  });

  it('harus menolak item bertipe PRODUCT atau milik partner lain pada POST /quotations', async () => {
    const customer = await prisma.customers.findFirst();
    assert.ok(customer);

    const tempProduct = await prisma.products_services.create({
      data: {
        sku: `PRD-TEST-${Date.now()}`,
        name: 'Produk Fisik Uji Tolak Quotation',
        type: 'PRODUCT',
        price: 50000,
        partner_id: SEEDED_PARTNER_JASA_ID,
      },
    });

    try {
      const res = await createQuotationHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            service_request_id: '00000000-0000-4000-8000-000000000088',
            customer_id: customer.id,
            items: [{ product_service_id: tempProduct.id, quantity: 1, unit_price: 50000 }],
          }),
        })
      );
      assert.equal(res.status, 400);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
    } finally {
      await prisma.products_services.delete({ where: { id: tempProduct.id } }).catch(() => undefined);
    }
  });

  it('harus menjalankan alur penuh v4.2: service_request -> draf -> 409 duplikat -> send-whatsapp (terkirim) -> Partner Jasa Tandai disetujui (disetujui)', async () => {
    const serviceItem = await prisma.products_services.findFirst({
      where: { type: 'SERVICE', is_active: true, partner_id: SEEDED_PARTNER_JASA_ID },
    });
    assert.ok(serviceItem, 'Item Jasa aktif wajib ada');

    const uniqSuffix = Date.now();
    const customer = await prisma.customers.create({
      data: {
        partner_id: SEEDED_PARTNER_JASA_ID,
        name: `Pelanggan Workflow ${uniqSuffix}`,
        email: `wf-${uniqSuffix}@example.com`,
        phone: `0812${String(uniqSuffix).slice(-8)}`,
      },
    });

    const serviceReq = await prisma.service_requests.create({
      data: {
        request_number: `PMT-202612-${String(uniqSuffix).slice(-4)}`,
        partner_id: SEEDED_PARTNER_JASA_ID,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_email: customer.email || `wf-${uniqSuffix}@example.com`,
        customer_phone: customer.phone,
        title: 'Desain Landing Page Perusahaan',
        status: 'baru',
      },
    });

    let quotationId: string | undefined;
    try {
      // 1. POST /quotations dengan service_request_id -> draf + service_requests jadi sudah_ditawarkan
      const createRes = await createQuotationHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            service_request_id: serviceReq.id,
            notes: 'Estimasi pengerjaan 7 hari kerja',
            items: [{ product_service_id: serviceItem.id, quantity: 2, unit_price: 250000, tax_rate: 11 }],
          }),
        })
      );
      assert.equal(createRes.status, 201);
      const createdJson = await createRes.json();
      quotationId = createdJson.data.id;
      assert.equal(createdJson.data.status, 'draf');
      assert.equal(createdJson.data.service_request_id, serviceReq.id);
      assert.equal(createdJson.data.subtotal, '500000.00');
      assert.equal(createdJson.data.tax_amount, '0.00');
      assert.equal(createdJson.data.total_amount, '500000.00');

      const updatedReq = await prisma.service_requests.findUnique({ where: { id: serviceReq.id } });
      assert.equal(updatedReq?.status, 'sudah_ditawarkan');

      // 2. Duplikat quotation untuk service_request_id yang sama -> 409
      const dupRes = await createQuotationHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            service_request_id: serviceReq.id,
            items: [{ product_service_id: serviceItem.id, quantity: 1, unit_price: 100000 }],
          }),
        })
      );
      assert.equal(dupRes.status, 409);

      // 3. Partner Jasa Tandai disetujui sebelum terkirim (masih draf) -> 422 QUOTATION_NOT_SENT (PRD §6.2)
      const earlyApprove = await approveQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/approve`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(earlyApprove.status, 422);
      const earlyApproveJson = await earlyApprove.json();
      assert.equal(earlyApproveJson.error.code, 'QUOTATION_NOT_SENT');

      // 3b. Unduh PDF (PRD §6.2 GET /quotations/[id]/pdf): Partner Jasa -> 200 application/pdf; Admin -> 403
      const pdfRes = await getQuotationPdfHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/pdf`, {
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(pdfRes.status, 200);
      assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
      const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
      const pdfAscii = pdfBuf.toString('latin1');
      assert.equal(pdfAscii.includes('Rp\u00C2'), false, 'PDF tidak boleh mengandung mojibake RpÂ');
      assert.equal(pdfAscii.includes('GMT'), false, 'PDF tidak boleh mengandung Date.toString() mentah');
      assert.equal(pdfAscii.includes('Tanggal:  |'), false, 'Tanggal pada PDF tidak boleh kosong');
      assert.ok(pdfAscii.includes('Catatan untuk customer'), 'PDF detail harus memuat catatan customer');

      // 3c. PUT /quotations/[id] harus menolak valid_until < quotation_date eksisting (partial update) & unit_price = 0
      const invalidPartialDateRes = await updateQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ valid_until: '2000-01-01' }),
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(invalidPartialDateRes.status, 400);

      const zeroPricePutRes = await updateQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({
            items: [{ product_service_id: serviceItem.id, quantity: 1, unit_price: 0 }],
          }),
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(zeroPricePutRes.status, 400);

      const adminPdfRes = await getQuotationPdfHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/pdf`, {
          headers: { authorization: 'Bearer mock-admin-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(adminPdfRes.status, 403);

      // 4. Kirim ke WhatsApp via endpoint kanonis PRD §6.2 POST /send: draf -> terkirim + sent_at + wa_url
      const waRes = await sendQuotationCanonicalHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/send`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(waRes.status, 200);
      const waJson = await waRes.json();
      assert.equal(waJson.data.quotation.status, 'terkirim');
      assert.ok(waJson.data.quotation.sent_at);
      assert.match(waJson.data.wa_url, /^https:\/\/wa\.me\/62\d+\?text=/);
      assert.equal(waJson.data.whatsapp_url, waJson.data.wa_url);

      // Kirim WA ulang saat sudah terkirim -> tetap 200 tanpa menimpa sent_at awal
      const reWaRes = await sendWhatsAppHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/send-whatsapp`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(reWaRes.status, 200);
      const reWaJson = await reWaRes.json();
      assert.equal(reWaJson.data.quotation.sent_at, waJson.data.quotation.sent_at);

      // 5. Admin diblokir (403) pada GET list, detail, dan approve quotation (BR-03)
      const adminListRes = await getQuotationsHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations', {
          headers: { authorization: 'Bearer mock-admin-token' },
        })
      );
      assert.equal(adminListRes.status, 403);

      const adminDetailRes = await getQuotationByIdHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          headers: { authorization: 'Bearer mock-admin-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(adminDetailRes.status, 403);

      const adminApproveRes = await approveQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/approve`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-admin-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(adminApproveRes.status, 403);

      // 6. Partner Jasa pemilik klik "Tandai disetujui" -> disetujui + approved_at
      const approveRes = await approveQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}/approve`, {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(approveRes.status, 200);
      const approveJson = await approveRes.json();
      assert.equal(approveJson.data.status, 'disetujui');
      assert.ok(approveJson.data.approved_at);

      // 7. PUT /quotations/[id] pada penawaran Disetujui ditolak 422 QUOTATION_LOCKED (PRD §6.2)
      const lockedPutRes = await updateQuotationHandler(
        new Request(`http://localhost:3000/api/m4/v1/quotations/${quotationId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
          body: JSON.stringify({ notes: 'Coba ubah setelah disetujui' }),
        }),
        { params: Promise.resolve({ id: quotationId! }) }
      );
      assert.equal(lockedPutRes.status, 422);
      const lockedPutJson = await lockedPutRes.json();
      assert.equal(lockedPutJson.error.code, 'QUOTATION_LOCKED');

      // 8. Query filter ?status=APPROVED dinormalisasi ke status DB disetujui
      const approvedListRes = await getQuotationsHandler(
        new Request('http://localhost:3000/api/m4/v1/quotations?status=APPROVED&limit=20', {
          headers: { authorization: 'Bearer mock-partner-token' },
        })
      );
      assert.equal(approvedListRes.status, 200);
      const approvedListJson = await approvedListRes.json();
      assert.equal(
        approvedListJson.data.every((row: { status: string }) => row.status === 'disetujui'),
        true
      );
    } finally {
      if (quotationId) {
        await prisma.quotation_items.deleteMany({ where: { quotation_id: quotationId } });
        await prisma.quotations.delete({ where: { id: quotationId } }).catch(() => undefined);
      }
      await prisma.service_requests.delete({ where: { id: serviceReq.id } }).catch(() => undefined);
      await prisma.customers.delete({ where: { id: customer.id } }).catch(() => undefined);
    }
  });
});
