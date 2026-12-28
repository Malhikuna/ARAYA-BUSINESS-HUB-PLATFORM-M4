import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import { createJwtToken } from '../../src/lib/auth/jwt';
import { createProductSchema } from '../../src/lib/services/product.schema';
import { SEEDED_PARTNER_PRODUK_ID } from '../../src/lib/services/partner-directory';
import { POST as checkoutHandler } from '../../src/app/api/m4/v1/checkouts/route';
import { GET as listProductsHandler } from '../../src/app/api/m4/v1/products/route';

const SERVICE_KEY = process.env.SERVICE_KEY || 'araya-m4-service-key-2026';

describe('Katalog 50-Char Limit & Batch 5 Checkout Produk M5 Suite (Local Docker 5433)', () => {
  it('membatasi nama Produk & Jasa maksimal 50 karakter dan harga maksimal 12 digit', () => {
    const ok50 = createProductSchema.safeParse({
      sku: 'PRD-LEN-50',
      name: 'A'.repeat(50),
      description: 'Deskripsi produk valid minimal sepuluh karakter.',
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

  it('menjalankan alur Checkout Produk M5 (/checkouts, BR-11 wajib shipping_address, validasi stok tanpa auto-decrement, STOCK_INSUFFICIENT)', async () => {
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
        new Request('http://localhost:3000/api/m4/v1/checkouts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', authorization: `Bearer ${partnerToken}` },
          body: JSON.stringify({}),
        })
      );
      assert.equal(jwtDenied.status, 403);

      const noAddrRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkouts', {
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
      assert.equal(noAddrRes.status, 422);

      const overStockRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkouts', {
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
      const overStockJson = await overStockRes.json();
      assert.equal(overStockJson.error.code, 'STOCK_INSUFFICIENT');

      const okRes = await checkoutHandler(
        new Request('http://localhost:3000/api/m4/v1/checkouts', {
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

      // PRD v4.2 (BR-07, BR-11, Bab 4.2 #4): stok dikelola manual, checkout hanya validasi stok
      const prodAfter = await prisma.products_services.findUnique({ where: { id: product.id } });
      assert.equal(prodAfter?.stock, 5);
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

  it('mengisolasi GET /api/m4/v1/products secara ketat per partner_id (BR-03 / NFR-01)', async () => {
    const suffix = Date.now();
    const otherPartnerId = '00000000-0000-4000-8000-000000000099';
    const otherUserId = '10000000-0000-4000-8000-000000000099';
    await prisma.partner_profiles.upsert({
      where: { partner_id: otherPartnerId },
      update: { tipe_usaha: 'produk', is_verified: true },
      create: { partner_id: otherPartnerId, user_id: otherUserId, tipe_usaha: 'produk', is_verified: true },
    });
    const otherProduct = await prisma.products_services.create({
      data: {
        sku: `PRD-ISO-${suffix}`,
        name: 'Produk Partner Lain Terisolasi',
        type: 'PRODUCT',
        unit: 'Unit',
        stock: 10,
        price: 150000,
        is_active: true,
        partner_id: otherPartnerId,
      },
    });
    try {
      const partnerToken = await createJwtToken({
        sub: '10000000-0000-0000-0000-000000000002',
        user_id: '10000000-0000-0000-0000-000000000002',
        role: 'Partner',
        partner_id: SEEDED_PARTNER_PRODUK_ID,
      });
      const res = await listProductsHandler(
        new Request(`http://localhost:3000/api/m4/v1/products?limit=100&partner_id=${otherPartnerId}`, {
          headers: { authorization: `Bearer ${partnerToken}` },
        })
      );
      assert.equal(res.status, 200);
      const rows = (await res.json()).data as Array<{ id: string; partner_id: string }>;
      assert.equal(rows.some((r) => r.id === otherProduct.id), false);
      assert.ok(rows.every((r) => r.partner_id === SEEDED_PARTNER_PRODUK_ID));
    } finally {
      await prisma.products_services.delete({ where: { id: otherProduct.id } }).catch(() => undefined);
      await prisma.partner_profiles.delete({ where: { partner_id: otherPartnerId } }).catch(() => undefined);
    }
  });
});
