import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
  SEEDED_PARTNER_UNVERIFIED_ID,
} from '../../src/lib/services/partner-directory';
import { POST as createProductHandler } from '../../src/app/api/m4/v1/products/route';
import { PATCH as updateProductHandler } from '../../src/app/api/m4/v1/products/[id]/route';
import { POST as bulkProductsHandler } from '../../src/app/api/m4/v1/products/bulk/route';
import { POST as createCustomerHandler } from '../../src/app/api/m4/v1/customers/route';
import { PATCH as updateCustomerHandler } from '../../src/app/api/m4/v1/customers/[id]/route';
import { saveImportedProductsToStorage } from '../../src/lib/data/mock-products';
import type { ProductItem } from '../../src/types/product';

const ADMIN_HEADERS = {
  'Content-Type': 'application/json',
  authorization: 'Bearer mock-admin-token',
};

describe('Administrator Penjualan PRD v4.2 Compliance Suite (Gaps #3, #5, #6, #7)', () => {
  it('POST /products menolak Admin tanpa partner_id, partner belum terverifikasi, dan tipe tidak sesuai BR-02 (422)', async () => {
    const stamp = Date.now();
    const createdIds: string[] = [];

    try {
      // 1. Tanpa partner_id -> 422
      const missingPartnerRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            sku: `PRD-ADM-MISS-${stamp}`,
            name: 'Produk Tanpa Partner',
            type: 'PRODUCT',
            price: 150000,
          }),
        })
      );
      assert.equal(missingPartnerRes.status, 422);

      // 2. Partner belum terverifikasi -> 422
      const unverifiedRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_UNVERIFIED_ID,
            sku: `PRD-ADM-UNV-${stamp}`,
            name: 'Produk Partner Unverified',
            type: 'PRODUCT',
            price: 150000,
          }),
        })
      );
      assert.equal(unverifiedRes.status, 422);

      // 3. BR-02 mismatch: Partner Produk + tipe SERVICE -> 422
      const mismatchRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            name: 'Jasa Salah Partner',
            type: 'SERVICE',
            price: 350000,
          }),
        })
      );
      assert.equal(mismatchRes.status, 422);

      // 4. Valid verified Partner Produk + PRODUCT -> 201
      const validRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            sku: `PRD-ADM-OK-${stamp}`,
            name: 'Produk Valid Admin',
            type: 'PRODUCT',
            price: 250000,
            stock: 12,
            unit: 'Unit',
          }),
        })
      );
      assert.equal(validRes.status, 201);
      const validJson = await validRes.json();
      createdIds.push(validJson.data.id);
      assert.equal(validJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);
      assert.equal(validJson.data.type, 'PRODUCT');

      // 5. PATCH mencoba ubah type PRODUCT -> SERVICE -> 422 (BR-02 lock)
      const swapTypeRes = await updateProductHandler(
        new Request(`http://localhost:3000/api/m4/v1/products/${validJson.data.id}`, {
          method: 'PATCH',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({ type: 'SERVICE' }),
        }),
        { params: Promise.resolve({ id: validJson.data.id }) }
      );
      assert.equal(swapTypeRes.status, 422);

      // 6. PATCH dengan nama baru + usaha ubah partner_id -> 200 tetapi partner_id & type tetap terkunci
      const okPatchRes = await updateProductHandler(
        new Request(`http://localhost:3000/api/m4/v1/products/${validJson.data.id}`, {
          method: 'PATCH',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            name: 'Produk Valid Admin Revisi',
            type: 'PRODUCT',
            partner_id: SEEDED_PARTNER_JASA_ID,
          }),
        }),
        { params: Promise.resolve({ id: validJson.data.id }) }
      );
      assert.equal(okPatchRes.status, 200);
      const patchedJson = await okPatchRes.json();
      assert.equal(patchedJson.data.name, 'Produk Valid Admin Revisi');
      assert.equal(patchedJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);
      assert.equal(patchedJson.data.type, 'PRODUCT');
    } finally {
      if (createdIds.length > 0) {
        await prisma.products_services.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });

  it('POST /customers menolak Admin tanpa partner_id atau partner belum terverifikasi (422) & mengunci partner_id saat PATCH', async () => {
    const uniquePhone = `0817${String(Date.now()).slice(-8)}`;
    const createdIds: string[] = [];

    try {
      const noPartnerRes = await createCustomerHandler(
        new Request('http://localhost:3000/api/m4/v1/customers', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({ name: 'PT Tanpa Partner', phone: uniquePhone }),
        })
      );
      assert.equal(noPartnerRes.status, 422);

      const unverifiedRes = await createCustomerHandler(
        new Request('http://localhost:3000/api/m4/v1/customers', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_UNVERIFIED_ID,
            name: 'PT Partner Unverified',
            phone: uniquePhone,
          }),
        })
      );
      assert.equal(unverifiedRes.status, 422);

      const okRes = await createCustomerHandler(
        new Request('http://localhost:3000/api/m4/v1/customers', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            name: 'PT Pelanggan Admin Valid',
            phone: uniquePhone,
          }),
        })
      );
      assert.equal(okRes.status, 201);
      const okJson = await okRes.json();
      createdIds.push(okJson.data.id);
      assert.equal(okJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);

      const patchRes = await updateCustomerHandler(
        new Request(`http://localhost:3000/api/m4/v1/customers/${okJson.data.id}`, {
          method: 'PATCH',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            name: 'PT Pelanggan Admin Revisi',
            partner_id: SEEDED_PARTNER_JASA_ID,
          }),
        }),
        { params: Promise.resolve({ id: okJson.data.id }) }
      );
      assert.equal(patchRes.status, 200);
      const patchJson = await patchRes.json();
      assert.equal(patchJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);
    } finally {
      if (createdIds.length > 0) {
        await prisma.customers.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });

  it('POST /products/bulk menjalankan impor parsial BR-04 (simpan valid, laporkan gagal) & 422 saat 0 valid', async () => {
    const stamp = Date.now();
    const createdIds: string[] = [];

    try {
      // Campuran: 2 valid + 1 tipe salah + 1 duplikat dalam batch + 1 nama terlalu pendek
      const partialRes = await bulkProductsHandler(
        new Request('http://localhost:3000/api/m4/v1/products/bulk', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            items: [
              { sku: `PRD-BLK1-${stamp}`, name: 'Kabel LAN Cat6', type: 'PRODUCT', price: 85000, stock: 20, unit: 'Unit' },
              { sku: `SRV-BLK2-${stamp}`, name: 'Jasa Salah Tipe', type: 'SERVICE', price: 200000, unit: 'Paket' },
              { sku: `PRD-BLK1-${stamp}`, name: 'Duplikat SKU Batch', type: 'PRODUCT', price: 90000, stock: 5, unit: 'Unit' },
              { sku: `PRD-BLK4-${stamp}`, name: 'AB', type: 'PRODUCT', price: 50000, stock: 1, unit: 'Unit' },
              { sku: `PRD-BLK5-${stamp}`, name: 'Switch Gigabit 8 Port', type: 'PRODUCT', price: 420000, stock: 8, unit: 'Unit' },
            ],
          }),
        })
      );
      assert.equal(partialRes.status, 201);
      const partialJson = await partialRes.json();
      assert.equal(partialJson.success, true);
      assert.equal(partialJson.data.inserted, 2);
      assert.equal(partialJson.data.total_inserted, 2);
      assert.equal(partialJson.data.failed.length, 3);
      assert.deepEqual(
        partialJson.data.failed.map((f: { row: number }) => f.row),
        [2, 3, 4]
      );
      for (const item of partialJson.data.items as Array<{ id: string }>) {
        createdIds.push(item.id);
      }

      // 0 baris valid -> HTTP 422 dengan rincian failed
      const zeroValidRes = await bulkProductsHandler(
        new Request('http://localhost:3000/api/m4/v1/products/bulk', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            items: [
              { sku: `PRD-BLK1-${stamp}`, name: 'Sudah Ada Di DB', type: 'PRODUCT', price: 85000, stock: 5, unit: 'Unit' },
              { name: 'Jasa Ke Partner Produk', type: 'SERVICE', price: 100000, unit: 'Paket' },
            ],
          }),
        })
      );
      assert.equal(zeroValidRes.status, 422);
      const zeroJson = await zeroValidRes.json();
      assert.equal(zeroJson.success, false);
      assert.equal(zeroJson.data.inserted, 0);
      assert.equal(zeroJson.data.failed.length, 2);
    } finally {
      if (createdIds.length > 0) {
        await prisma.products_services.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });

  it('saveImportedProductsToStorage memetakan rincian baris gagal pada respons parsial 201 dan gagal total 422', async () => {
    const sample: ProductItem[] = [
      { id: 'ITEM-A', sku: 'PRD-TST-01', name: 'Item Uji', category: 'Produk', price: '100000.00', description: 'Desc', status: 'Aktif', stock: 5, unit: 'Unit' },
    ];
    const partialFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { inserted: 1, total_inserted: 1, items: [], failed: [{ row: 2, name: 'Baris Salah', reason: 'SKU duplikat.' }] },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    const partial = await saveImportedProductsToStorage(sample, partialFetch);
    assert.equal(partial.ok, true);
    assert.equal(partial.insertedCount, 1);
    assert.equal(partial.failed?.length, 1);
    assert.equal(partial.failed?.[0].row, 2);

    const fail422Fetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'BULK_IMPORT_FAILED', message: 'Impor gagal: 0 baris valid.' },
          data: { inserted: 0, failed: [{ row: 1, name: 'Item Uji', reason: 'SKU sudah terdaftar.' }] },
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      );
    const failed = await saveImportedProductsToStorage(sample, fail422Fetch);
    assert.equal(failed.ok, false);
    assert.equal(failed.failed?.length, 1);
    assert.ok(failed.failed?.[0].reason.includes('SKU'));
  });
});
