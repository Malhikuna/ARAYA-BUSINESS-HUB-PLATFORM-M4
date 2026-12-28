import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductSchema } from '../../src/lib/services/product.service';
import { GET as getProductsHandler, POST as createProductHandler } from '../../src/app/api/m4/v1/products/route';
import { GET as getProductByIdHandler, DELETE as deleteProductByIdHandler } from '../../src/app/api/m4/v1/products/[id]/route';

describe('Product & Service CRUD API Test Suite (M4-US1 / PRO-12)', () => {
  describe('1. Zod Schema Validation', () => {
    it('harus menolak jika field wajib Nama atau Harga tidak ada (SKU opsional karena auto-generate)', () => {
      const parsed = createProductSchema.safeParse({
        type: 'SERVICE',
      });

      assert.equal(parsed.success, false);
      if (!parsed.success) {
        const errors = parsed.error.format();
        assert.ok(errors.name);
        assert.ok(errors.price);
      }
    });

    it('harus menolak jika nama produk/jasa hanya berupa angka atau kurang dari 3 karakter', () => {
      const onlyNumbers = createProductSchema.safeParse({
        sku: 'SRV-NUM-001',
        name: '123456',
        type: 'SERVICE',
        price: 100000,
      });
      assert.equal(onlyNumbers.success, false);

      const tooShort = createProductSchema.safeParse({
        sku: 'PRD-SHT-001',
        name: 'AB',
        type: 'PRODUCT',
        price: 100000,
      });
      assert.equal(tooShort.success, false);
    });

    it('harus menolak harga negatif (nonnegative constraint)', () => {
      const parsed = createProductSchema.safeParse({
        sku: 'TEST-SKU-001',
        name: 'Item Uji Coba',
        type: 'PRODUCT',
        price: -25000,
      });

      assert.equal(parsed.success, false);
      if (!parsed.success) {
        const errors = parsed.error.format();
        assert.ok(errors.price);
        assert.ok(errors.price._errors[0].includes('negatif'));
      }
    });

    it('harus otomatis menormalkan tipe "Jasa" / "Barang" ke standar sistem ("SERVICE" / "PRODUCT")', () => {
      const serviceParse = createProductSchema.safeParse({
        sku: 'SRV-TEST',
        name: 'Jasa Konsultasi',
        description: 'Layanan konsultasi bisnis profesional lengkap.',
        type: 'jasa',
        price: 100000,
      });
      assert.equal(serviceParse.success, true);
      if (serviceParse.success) {
        assert.equal(serviceParse.data.type, 'SERVICE');
      }

      const productParse = createProductSchema.safeParse({
        sku: 'PRD-TEST',
        name: 'Produk Fisik',
        description: 'Produk fisik berkualitas tinggi siap kirim.',
        type: 'barang',
        price: 250000,
      });
      assert.equal(productParse.success, true);
      if (productParse.success) {
        assert.equal(productParse.data.type, 'PRODUCT');
      }
    });

    it('harus menolak tipe yang di luar standar (bukan PRODUCT / SERVICE, termasuk ASSET)', () => {
      const invalidParsed = createProductSchema.safeParse({
        sku: 'INV-TEST',
        name: 'Item Invalid',
        type: 'INVALID_TYPE',
        price: 100000,
      });
      assert.equal(invalidParsed.success, false);

      const assetParsed = createProductSchema.safeParse({
        sku: 'AST-TEST',
        name: 'Aset Legacy',
        type: 'ASSET',
        price: 100000,
      });
      assert.equal(assetParsed.success, false);
    });
  });

  describe('2. HTTP Route Handlers', () => {
    it('POST /api/m4/v1/products menolak request tanpa autentikasi (401) & GET /products menolak Bearer invalid (401)', async () => {
      const unauthPost = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Tanpa Auth', price: '100000.00' }),
        })
      );
      assert.equal(unauthPost.status, 401);

      const invalidGet = await getProductsHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          headers: { authorization: 'Bearer invalid-token-xyz' },
        })
      );
      assert.equal(invalidGet.status, 401);
    });

    it('POST /api/m4/v1/products harus menolak payload kosong dengan 422 dan pesan Data belum lengkap', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({}),
      });

      const res = await createProductHandler(req);
      assert.equal(res.status, 422);

      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
      assert.match(json.error.message, /Data belum lengkap/i);
      assert.ok(json.error.fields.name);
      assert.ok(json.error.fields.price);
    });

    it('POST /api/m4/v1/products harus menolak duplikasi SKU (409 DUPLICATE_SKU)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          sku: 'SRV-CONS-001',
          name: 'Paket Kloning Konsultasi',
          description: 'Deskripsi paket kloning konsultasi minimal sepuluh huruf.',
          type: 'SERVICE',
          price: 2000000,
        }),
      });

      const res = await createProductHandler(req);
      assert.equal(res.status, 409);

      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'DUPLICATE_SKU');
      assert.ok(json.error.message.includes('sudah terdaftar'));
    });

    it('GET /api/m4/v1/products publik hanya mengembalikan item aktif (K-05) secara terpaginasi (200)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products?page=1&limit=50');
      const res = await getProductsHandler(req);

      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(Array.isArray(json.data));
      assert.ok(json.data.every((item: { is_active: boolean }) => item.is_active === true));
      assert.ok(json.meta);
      assert.ok(json.meta.total >= 3);
    });

    it('GET /api/m4/v1/products/[id] harus mengembalikan 404 jika ID tidak ditemukan', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products/00000000-0000-0000-0000-000000000999');
      const res = await getProductByIdHandler(req, {
        params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }),
      });

      assert.equal(res.status, 404);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'PRODUCT_NOT_FOUND');
    });

    it('POST /api/m4/v1/products dengan type SERVICE tanpa SKU harus auto-generate SKU SRV- (TB-06)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({
          name: 'Jasa Audit Infrastruktur Cloud',
          description: 'Layanan audit infrastruktur cloud menyeluruh.',
          type: 'SERVICE',
          price: '4500000.00',
          unit: 'Sesi',
        }),
      });

      const res = await createProductHandler(req);
      assert.equal(res.status, 201);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.data.sku.startsWith('SRV-'));
      assert.equal(json.data.stock, 0);

      if (json.data?.id) {
        await deleteProductByIdHandler(
          new Request(`http://localhost:3000/api/m4/v1/products/${json.data.id}`, {
            headers: { authorization: 'Bearer mock-partner-token' },
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
      }
    });

    it('POST /api/m4/v1/products dengan type PRODUCT tanpa SKU harus auto-generate SKU PRD-', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock-partner-product-token',
        },
        body: JSON.stringify({
          name: 'Switch Jaringan Managed 16 Port',
          description: 'Switch jaringan managed gigabit enam belas port.',
          type: 'PRODUCT',
          price: 2250000,
          unit: 'Unit',
          stock: 6,
        }),
      });

      const res = await createProductHandler(req);
      assert.equal(res.status, 201);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.data.sku.startsWith('PRD-'));
      assert.equal(json.data.stock, 6);

      if (json.data?.id) {
        await deleteProductByIdHandler(
          new Request(`http://localhost:3000/api/m4/v1/products/${json.data.id}`, {
            headers: { Authorization: 'Bearer mock-partner-product-token' },
          }),
          { params: Promise.resolve({ id: json.data.id }) }
        );
      }
    });
  });
});
