import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import { createJwtToken } from '../../src/lib/auth/jwt';
import { createProductSchema } from '../../src/lib/services/product.schema';
import { SEEDED_PARTNER_PRODUK_ID } from '../../src/lib/services/partner-directory';
import { POST as checkoutHandler } from '../../src/app/api/m4/v1/checkout/route';

const SERVICE_KEY = process.env.SERVICE_KEY || 'araya-m4-service-key-2026';

describe('Katalog 50-Char Limit & Batch 5 Checkout Produk M5 Suite (Local Docker 5433)', () => {
  it('membatasi nama Produk & Jasa maksimal 50 karakter dan harga maksimal 12 digit', () => {
    const ok50 = createProductSchema.safeParse({
      sku: 'PRD-LEN-50',
      name: 'A'.repeat(50),
      type: 'PRODUCT',
      price: 999999999999,
      stock: 5,
    });
    assert.equal(ok50.success, true);

    const fail51 = createProductSchema.safeParse({
      sku: 'PRD-LEN-51',
      name: 'A'.repeat(51),
      type: 'SERVICE',
      price: 1500000,
    });
    assert.equal(fail51.success, false);

    const fail13Digits = createProductSchema.safeParse({
      sku: 'PRD-PRC-13',
      name: 'Produk Harga Kelewat Besar',
      type: 'PRODUCT',
      price: 1000000000000,
      stock: 1,
    });
    assert.equal(fail13Digits.success, false);
  });

  it('menjalankan alur Checkout Produk M5 (BR-11 wajib shipping_address, potong stok atomik, Invoice Belum lunas tanpa Order)', async () => {
    const suffix = Date.now();
    const product = await prisma.products_services.create({
      data: {
        sku: `PRD-CHK-${suffix}`,
        name: 'Produk Checkout Uji',
        type: 'PRODUCT',
        unit: 'Unit',
        stock: 5,
        price: 200000,
        is_active: true,
        partner_id: SEEDED_PARTNER_PRODUK_ID,
      },
    });

    let invoiceId: string | undefined;
    let customerId: string | undefined;
    try {
      const partnerToken = await createJwtToken({
        sub: '10000000-0000-0000-0000-000000000002',
        user_id: '10000000-0000-0000-0000-000000000002',
        role: 'Partner',
        partner_id: SEEDED_PARTNER_PRODUK_ID,
      });
      const jwtDenied = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: `Bearer ${partnerToken}` },
          body: JSON.stringify({}),
        })
      );
      assert.equal(jwtDenied.status, 403);

      const noAddrRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-service-key': SERVICE_KEY },
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            customer_name: 'Pembeli M5',
            customer_phone: `0814${String(suffix).slice(-8)}`,
            items: [{ product_service_id: product.id, quantity: 2 }],
          }),
        })
      );
      assert.equal(noAddrRes.status, 400);

      const overStockRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-service-key': SERVICE_KEY },
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            customer_name: 'Pembeli M5',
            customer_phone: `0814${String(suffix).slice(-8)}`,
            shipping_address: 'Jl. Setiabudi No. 193, Bandung',
            items: [{ product_service_id: product.id, quantity: 9 }],
          }),
        })
      );
      assert.equal(overStockRes.status, 422);

      const okRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-service-key': SERVICE_KEY },
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            customer_name: 'Pembeli M5 Valid',
            customer_phone: `0814${String(suffix).slice(-8)}`,
            shipping_address: 'Jl. Setiabudi No. 193, Bandung',
            items: [{ product_service_id: product.id, quantity: 2 }],
          }),
        })
      );
      assert.equal(okRes.status, 201);
      const okData = (await okRes.json()).data;
      invoiceId = okData.id;
      customerId = okData.customer_id;
      assert.equal(okData.status, 'belum_lunas');
      assert.equal(okData.order_id, null);
      assert.equal(okData.tax_amount, '0.00');
      assert.equal(okData.total_amount, '400000.00');
      assert.equal(okData.shipping_address, 'Jl. Setiabudi No. 193, Bandung');
      assert.match(okData.tracking_code, /^\d{8}$/);

      const prodAfter = await prisma.products_services.findUnique({ where: { id: product.id } });
      assert.equal(prodAfter?.stock, 3);
    } finally {
      if (invoiceId) {
        await prisma.invoice_items.deleteMany({ where: { invoice_id: invoiceId } });
        await prisma.invoices.delete({ where: { id: invoiceId } }).catch(() => undefined);
      }
      if (customerId) {
        await prisma.customers.delete({ where: { id: customerId } }).catch(() => undefined);
      }
      await prisma.products_services.delete({ where: { id: product.id } }).catch(() => undefined);
    }
  });
});
