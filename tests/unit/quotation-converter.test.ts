import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Quotation } from '../../src/lib/sales/types';
import { prisma } from '../../src/lib/prisma';
import { SEEDED_PARTNER_JASA_ID } from '../../src/lib/services/partner-directory';
import { convertQuotationToInvoiceDomain, QuotationNotApprovedError, EmptyQuotationItemsError, QuotationAlreadyConvertedError } from '../../src/lib/sales/quotation-converter';
import { POST } from '../../src/app/api/v1/quotations/[id]/convert/route';

describe('Quotation to Invoice Conversion Test Suite (M4-US2 / PRO-20)', () => {
  const validAcceptedQuotation: Quotation = {
    id: 'quo_test_01',
    number: 'QUO-202610-0001',
    partnerId: 'ptr_01J9ZN5R1D',
    customerId: 'cus_01J9ZP2A8C',
    status: 'ACCEPTED', // Disetujui
    validUntil: '2026-11-30',
    subtotal: '150000.00',
    discountTotal: '0.00',
    taxTotal: '16500.00',
    grandTotal: '166500.00',
    items: [
      {
        productId: 'prd_01',
        nameSnapshot: 'Kaos Polos Unpas',
        unitPriceSnapshot: '75000.00',
        quantity: 2,
        discount: '0.00',
        taxRateSnapshot: '0.1100',
        lineNet: '150000.00',
        lineTax: '16500.00',
        lineTotal: '166500.00',
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  describe('1. Domain Logic Unit Tests', () => {
    it('AC1: Berhasil mengonversi quotation ACCEPTED menjadi invoice berstatus ISSUED (Belum lunas)', () => {
      const invoice = convertQuotationToInvoiceDomain(validAcceptedQuotation, null, {
        invoiceSequenceNumber: 5,
      });

      assert.equal(invoice.status, 'ISSUED');
      assert.equal(invoice.quotationId, validAcceptedQuotation.id);
      assert.equal(invoice.grandTotal, validAcceptedQuotation.grandTotal);
      assert.equal(invoice.subtotal, validAcceptedQuotation.subtotal);
      assert.equal(invoice.taxTotal, validAcceptedQuotation.taxTotal);
      assert.equal(invoice.items.length, 1);
      assert.match(invoice.number, /^INV-\d{6}-0005$/);
      assert.ok(invoice.payUrl?.includes(invoice.id));
    });

    it('AC2: Menolak konversi jika quotation berstatus DRAFT', () => {
      const draftQuotation: Quotation = {
        ...validAcceptedQuotation,
        status: 'DRAFT',
      };

      assert.throws(
        () => convertQuotationToInvoiceDomain(draftQuotation),
        (err: Error) => {
          assert.ok(err instanceof QuotationNotApprovedError);
          assert.match(err.message, /belum disetujui/i);
          return true;
        },
      );
    });

    it('AC2: Menolak konversi jika quotation berstatus SENT, REJECTED, atau EXPIRED', () => {
      const statuses: Array<Quotation['status']> = ['SENT', 'REJECTED', 'EXPIRED'];
      for (const st of statuses) {
        const quo: Quotation = { ...validAcceptedQuotation, status: st };
        assert.throws(() => convertQuotationToInvoiceDomain(quo), QuotationNotApprovedError);
      }
    });

    it('AC3: Menolak konversi jika item quotation kosong', () => {
      const emptyItemsQuo: Quotation = {
        ...validAcceptedQuotation,
        items: [],
      };

      assert.throws(() => convertQuotationToInvoiceDomain(emptyItemsQuo), EmptyQuotationItemsError);
    });

    it('Menolak jika quotation sudah pernah dikonversi sebelumnya (Idempotensi/Duplicate check)', () => {
      const existingInvoice = convertQuotationToInvoiceDomain(validAcceptedQuotation);
      assert.throws(() => convertQuotationToInvoiceDomain(validAcceptedQuotation, existingInvoice), QuotationAlreadyConvertedError);
    });
  });

  describe('2. Endpoint HTTP Route Handler Tests (Kanonis v4.2 via /api/v1 alias)', () => {
    it('Endpoint POST menolak Admin (403), Partner Produk (403), dan request tanpa token (401)', async () => {
      const unauthRes = await POST(
        new Request('http://localhost:3000/api/v1/quotations/00000000-0000-0000-0000-000000000999/convert', {
          method: 'POST',
        }),
        { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }) }
      );
      assert.equal(unauthRes.status, 401);

      const adminRes = await POST(
        new Request('http://localhost:3000/api/v1/quotations/00000000-0000-0000-0000-000000000999/convert', {
          method: 'POST',
          headers: { authorization: 'Bearer mock-admin-token' },
        }),
        { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }) }
      );
      assert.equal(adminRes.status, 403);

      const prodRes = await POST(
        new Request('http://localhost:3000/api/v1/quotations/00000000-0000-0000-0000-000000000999/convert', {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-product-token' },
        }),
        { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }) }
      );
      assert.equal(prodRes.status, 403);
    });

    it('Endpoint POST menolak quotation tidak ditemukan (404), menolak status draf (422 QUOTATION_NOT_APPROVED), dan mengonversi disetujui -> invoice belum_lunas + kode lacak 8 digit (201)', async () => {
      const notFoundRes = await POST(
        new Request('http://localhost:3000/api/v1/quotations/00000000-0000-0000-0000-000000000999/convert', {
          method: 'POST',
          headers: { authorization: 'Bearer mock-partner-token' },
        }),
        { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }) }
      );
      assert.equal(notFoundRes.status, 404);

      const [serviceItem, customer] = await Promise.all([
        prisma.products_services.findFirst({
          where: { partner_id: SEEDED_PARTNER_JASA_ID, type: 'SERVICE', is_active: true },
        }),
        prisma.customers.findFirst({ where: { partner_id: SEEDED_PARTNER_JASA_ID } }),
      ]);
      assert.ok(serviceItem && customer, 'Seed Partner Jasa harus tersedia di Docker lokal');

      const ts = Date.now();
      let quotationId: string | null = null;
      let invoiceId: string | null = null;
      try {
        const draftQuo = await prisma.quotations.create({
          data: {
            quotation_number: `PNW-TEST-${ts}`,
            partner_id: SEEDED_PARTNER_JASA_ID,
            customer_id: customer.id,
            quotation_date: new Date(),
            status: 'draf',
            subtotal: '150000.00',
            discount_amount: '0.00',
            tax_amount: '0.00',
            total_amount: '150000.00',
            quotation_items: {
              create: [{
                product_service_id: serviceItem.id,
                description: serviceItem.name,
                quantity: 1,
                unit_price: '150000.00',
                discount_amount: '0.00',
                tax_rate: '0.00',
                subtotal: '150000.00',
                tax_amount: '0.00',
                total_amount: '150000.00',
              }],
            },
          },
        });
        quotationId = draftQuo.id;

        const draftRes = await POST(
          new Request(`http://localhost:3000/api/v1/quotations/${draftQuo.id}/convert`, {
            method: 'POST',
            headers: { authorization: 'Bearer mock-partner-token' },
          }),
          { params: Promise.resolve({ id: draftQuo.id }) }
        );
        assert.equal(draftRes.status, 422);
        const draftJson = await draftRes.json();
        assert.equal(draftJson.error.code, 'QUOTATION_NOT_APPROVED');

        await prisma.quotations.update({
          where: { id: draftQuo.id },
          data: { status: 'disetujui', approved_at: new Date() },
        });

        const okRes = await POST(
          new Request(`http://localhost:3000/api/v1/quotations/${draftQuo.id}/convert`, {
            method: 'POST',
            headers: { authorization: 'Bearer mock-partner-token' },
          }),
          { params: Promise.resolve({ id: draftQuo.id }) }
        );
        assert.equal(okRes.status, 201);
        const okJson = await okRes.json();
        assert.equal(okJson.success, true);
        invoiceId = okJson.data.id;
        assert.equal(okJson.data.status, 'belum_lunas');
        assert.match(String(okJson.data.tracking_code), /^\d{8}$/);
        assert.equal(okJson.data.order_id, null);
      } finally {
        if (invoiceId) {
          await prisma.invoice_items.deleteMany({ where: { invoice_id: invoiceId } });
          await prisma.invoices.deleteMany({ where: { id: invoiceId } });
        }
        if (quotationId) {
          await prisma.quotation_items.deleteMany({ where: { quotation_id: quotationId } });
          await prisma.quotations.deleteMany({ where: { id: quotationId } });
        }
      }
    });
  });
});
