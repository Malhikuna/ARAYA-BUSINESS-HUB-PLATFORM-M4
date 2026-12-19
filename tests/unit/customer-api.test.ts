import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from '../../src/lib/services/partner-directory';
import { validateCustomerInput, CustomerValidationError } from '../../src/lib/services/customer.service';
import { deleteCustomerFromStorage } from '../../src/lib/data/mock-customers';
import { GET as getCustomersHandler, POST as createCustomerHandler } from '../../src/app/api/m4/v1/customers/route';
import {
  GET as getCustomerByIdHandler,
  DELETE as deleteCustomerByIdHandler,
} from '../../src/app/api/m4/v1/customers/[id]/route';

describe('Customer API & Validation Test Suite (M4-US1 / PRO-13)', () => {
  describe('1. Validasi Field Wajib (CustomerInput)', () => {
    it('harus menolak jika nama kosong, hanya angka, atau kurang dari 3 karakter', () => {
      assert.throws(
        () => validateCustomerInput({ name: '', email: 'test@example.com', phone: '+628123456789' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.name === 'Nama pelanggan wajib diisi.'
      );
      assert.throws(
        () => validateCustomerInput({ name: '787878787878', email: 'test@example.com', phone: '+628123456789' }),
        (err: unknown) =>
          err instanceof CustomerValidationError && err.fields.name === 'Nama pelanggan tidak boleh hanya berupa angka.'
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT', email: 'test@example.com', phone: '+628123456789' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.name === 'Nama pelanggan minimal 3 karakter.'
      );
    });

    it('harus menolak jika format email tidak valid', () => {
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: 'bukan-email-valid', phone: '+628123456789' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.email === 'Format email pelanggan tidak valid.'
      );
    });

    it('harus menegakkan format tunggal +62 (10-14 digit) selaras dengan FE', () => {
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: 'valid@example.com', phone: '081234567890' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes('+62')
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: 'valid@example.com', phone: '6281234567890' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes('+62')
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: 'valid@example.com', phone: '+62812345' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes('minimal 10 digit')
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: 'valid@example.com', phone: '+6281234567890123' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes('maksimal 14 digit')
      );
    });

    it('harus menerima format +62 dengan spasi atau strip dan menyimpannya dalam bentuk kanonis +628...', () => {
      const spaced = validateCustomerInput({ name: 'PT Contoh', phone: '+62 812 3456 7890' });
      assert.equal(spaced.phone, '+6281234567890');
      const dashed = validateCustomerInput({ name: 'PT Contoh Dua', phone: '+62812-3456-7890' });
      assert.equal(dashed.phone, '+6281234567890');
    });

    it('harus menolak nama > 80, email > 100, dan alamat > 160 karakter agar tampilan tetap rapi', () => {
      assert.throws(
        () => validateCustomerInput({ name: 'A'.repeat(81), phone: '+6281234567890' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.name === 'Nama pelanggan maksimal 80 karakter.'
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', email: `${'a'.repeat(100)}@x.co`, phone: '+6281234567890' }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.email === 'Email pelanggan maksimal 100 karakter.'
      );
      assert.throws(
        () => validateCustomerInput({ name: 'PT Contoh', phone: '+6281234567890', address: 'a'.repeat(161) }),
        (err: unknown) => err instanceof CustomerValidationError && err.fields.address === 'Alamat pelanggan maksimal 160 karakter.'
      );
      const ok = validateCustomerInput({ name: 'PT Contoh', phone: '+6281234567890', address: 'a'.repeat(160) });
      assert.equal(ok.address?.length, 160);
    });

    it('harus meloloskan payload wajib (nama & nomor WhatsApp) meski email dan alamat dikosongkan (v4.2)', () => {
      const minimalValid = validateCustomerInput({
        name: '  CV Sukses Makmur  ',
        email: '',
        phone: '  +6281234567890 ',
        address: '',
      });

      assert.equal(minimalValid.name, 'CV Sukses Makmur');
      assert.equal(minimalValid.email, null);
      assert.equal(minimalValid.phone, '+6281234567890');
      assert.equal(minimalValid.address, null);

      const fullValid = validateCustomerInput({
        name: '  CV Sukses Makmur  ',
        email: '  INFO@SUKSES.COM ',
        phone: '  +6281234567890 ',
        address: 'Jl. Riau No. 10',
      });
      assert.equal(fullValid.email, 'info@sukses.com');
      assert.equal(fullValid.address, 'Jl. Riau No. 10');
    });
  });

  describe('2. Endpoint HTTP Route Handlers', () => {
    it('GET & POST /api/m4/v1/customers menolak request tanpa autentikasi dengan 401 (A3)', async () => {
      const unauthGet = await getCustomersHandler(new Request('http://localhost:3000/api/m4/v1/customers'));
      assert.equal(unauthGet.status, 401);

      const unauthPost = await createCustomerHandler(
        new Request('http://localhost:3000/api/m4/v1/customers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Tanpa Auth', phone: '+6281234567890' }),
        })
      );
      assert.equal(unauthPost.status, 401);
    });

    it('POST /api/m4/v1/customers harus menolak payload kosong dengan 422 dan pesan Data belum lengkap', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-partner-token' },
        body: JSON.stringify({}),
      });

      const res = await createCustomerHandler(req);
      assert.equal(res.status, 422);

      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
      assert.match(json.error.message, /Data belum lengkap/i);
      assert.ok(json.error.fields.name);
      assert.ok(json.error.fields.phone);
      assert.equal(json.error.fields.email, undefined);
    });

    it('POST /api/m4/v1/customers mengizinkan email kosong/duplikat dan membatasi duplikasi pada (partner_id, phone)', async () => {
      const uniquePhone = `+62819${String(Date.now()).slice(-7)}`;
      const sharedEmail = `shared.${Date.now()}@example.com`;
      const createdIds: string[] = [];

      try {
        // 1. Buat pelanggan pertama untuk Partner Jasa tanpa email & tanpa alamat
        const res1 = await createCustomerHandler(
          new Request('http://localhost:3000/api/m4/v1/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-admin-token' },
            body: JSON.stringify({
              partner_id: SEEDED_PARTNER_JASA_ID,
              name: 'Pelanggan Tanpa Email',
              phone: uniquePhone,
            }),
          })
        );
        assert.equal(res1.status, 201);
        const json1 = await res1.json();
        assert.equal(json1.data.email, null);
        assert.equal(json1.data.address, null);
        createdIds.push(json1.data.id);

        // 2. Nomor WhatsApp yang sama di Partner yang sama -> ditolak 409 DUPLICATE_PHONE
        const resDupSamePartner = await createCustomerHandler(
          new Request('http://localhost:3000/api/m4/v1/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-admin-token' },
            body: JSON.stringify({
              partner_id: SEEDED_PARTNER_JASA_ID,
              name: 'Duplikat Nomor Partner Sama',
              email: sharedEmail,
              phone: uniquePhone,
            }),
          })
        );
        assert.equal(resDupSamePartner.status, 409);
        const dupJson = await resDupSamePartner.json();
        assert.equal(dupJson.error.code, 'DUPLICATE_PHONE');

        // 3. Nomor WhatsApp yang sama di Partner BERBEDA -> diizinkan (201)
        const resDiffPartner = await createCustomerHandler(
          new Request('http://localhost:3000/api/m4/v1/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-admin-token' },
            body: JSON.stringify({
              partner_id: SEEDED_PARTNER_PRODUK_ID,
              name: 'Pelanggan Nomor Sama Partner Beda',
              email: sharedEmail,
              phone: uniquePhone,
            }),
          })
        );
        assert.equal(resDiffPartner.status, 201);
        createdIds.push((await resDiffPartner.json()).data.id);

        // 4. Email yang sama dengan nomor WhatsApp berbeda di Partner yang sama -> diizinkan (201)
        const resSameEmail = await createCustomerHandler(
          new Request('http://localhost:3000/api/m4/v1/customers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer mock-admin-token' },
            body: JSON.stringify({
              partner_id: SEEDED_PARTNER_PRODUK_ID,
              name: 'Pelanggan Email Sama Nomor Beda',
              email: sharedEmail,
              phone: `+62818${String(Date.now() + 1).slice(-7)}`,
            }),
          })
        );
        assert.equal(resSameEmail.status, 201);
        createdIds.push((await resSameEmail.json()).data.id);
      } finally {
        if (createdIds.length > 0) {
          await prisma.customers.deleteMany({ where: { id: { in: createdIds } } });
        }
      }
    });

    it('GET /api/m4/v1/customers harus mengembalikan daftar pelanggan dengan amplop seragam (200)', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/customers?page=1&limit=5', {
        headers: { authorization: 'Bearer mock-admin-token' },
      });
      const res = await getCustomersHandler(req);

      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(Array.isArray(json.data));
      assert.ok(json.meta);
      assert.ok(json.meta.total >= 3);
    });

    it('GET /api/m4/v1/customers/[id] harus mengembalikan 404 jika ID pelanggan tidak ditemukan', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/customers/00000000-0000-0000-0000-000000000999', {
        headers: { authorization: 'Bearer mock-admin-token' },
      });
      const res = await getCustomerByIdHandler(req, {
        params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }),
      });

      assert.equal(res.status, 404);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'CUSTOMER_NOT_FOUND');
    });

    it('GET /api/m4/v1/customers menegakkan isolasi partner_id antara Partner Produk dan Partner Jasa (BR-03)', async () => {
      const uniquePhone = `+62817${String(Date.now()).slice(-7)}`;
      let createdProdCustomerId: string | null = null;
      try {
        const createRes = await createCustomerHandler(
          new Request('http://localhost:3000/api/m4/v1/customers', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              authorization: 'Bearer mock-partner-product-token',
            },
            body: JSON.stringify({
              name: 'Pelanggan Isolasi Produk',
              phone: uniquePhone,
            }),
          })
        );
        assert.equal(createRes.status, 201);
        const createdJson = await createRes.json();
        createdProdCustomerId = createdJson.data.id;
        assert.equal(createdJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);

        // Partner Produk hanya melihat pelanggan milik PARTNER_PRODUK_ID
        const prodListRes = await getCustomersHandler(
          new Request('http://localhost:3000/api/m4/v1/customers?limit=100', {
            headers: { authorization: 'Bearer mock-partner-product-token' },
          })
        );
        assert.equal(prodListRes.status, 200);
        const prodListJson = await prodListRes.json();
        assert.ok(prodListJson.data.every((c: { partner_id: string }) => c.partner_id === SEEDED_PARTNER_PRODUK_ID));
        assert.ok(prodListJson.data.some((c: { id: string }) => c.id === createdProdCustomerId));

        // Partner Jasa TIDAK bisa melihat atau menghapus pelanggan milik Partner Produk (403)
        const jasaGetRes = await getCustomerByIdHandler(
          new Request(`http://localhost:3000/api/m4/v1/customers/${createdProdCustomerId}`, {
            headers: { authorization: 'Bearer mock-partner-token' },
          }),
          { params: Promise.resolve({ id: createdProdCustomerId! }) }
        );
        assert.equal(jasaGetRes.status, 403);
      } finally {
        if (createdProdCustomerId) {
          await prisma.customers.deleteMany({ where: { id: createdProdCustomerId } });
        }
      }
    });

    it('DELETE /api/m4/v1/customers/[id] menolak penghapusan jika pelanggan memiliki riwayat Order (400 CANNOT_DELETE_CUSTOMER)', async () => {
      const uniquePhone = `+62816${String(Date.now()).slice(-7)}`;
      const uniqueOrderNo = `ORD-TEST-${Date.now()}`;
      let customerId: string | null = null;
      let orderId: string | null = null;

      try {
        const cust = await prisma.customers.create({
          data: {
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            name: 'Pelanggan Dengan Order',
            phone: uniquePhone,
          },
        });
        customerId = cust.id;

        const order = await prisma.orders.create({
          data: {
            order_number: uniqueOrderNo,
            customer_id: cust.id,
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            status: 'NEW',
            subtotal: 100000,
            discount_amount: 0,
            tax_amount: 0,
            total_amount: 100000,
          },
        });
        orderId = order.id;

        const delRes = await deleteCustomerByIdHandler(
          new Request(`http://localhost:3000/api/m4/v1/customers/${cust.id}`, {
            method: 'DELETE',
            headers: { authorization: 'Bearer mock-partner-product-token' },
          }),
          { params: Promise.resolve({ id: cust.id }) }
        );
        assert.equal(delRes.status, 400);
        const delJson = await delRes.json();
        assert.equal(delJson.error.code, 'CANNOT_DELETE_CUSTOMER');
      } finally {
        if (orderId) await prisma.orders.deleteMany({ where: { id: orderId } });
        if (customerId) await prisma.customers.deleteMany({ where: { id: customerId } });
      }
    });

    it('deleteCustomerFromStorage melaporkan error jujur saat server menolak 400/403/network', async () => {
      const uuid = '22222222-2222-4222-8222-222222222222';
      const txFailFetch: typeof fetch = async () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'CANNOT_DELETE_CUSTOMER', message: 'Pelanggan memiliki riwayat transaksi.' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      const res400 = await deleteCustomerFromStorage(uuid, txFailFetch);
      assert.equal(res400.ok, false);
      assert.equal(res400.code, 'CANNOT_DELETE_CUSTOMER');

      const netFailFetch: typeof fetch = async () => { throw new Error('ECONNREFUSED'); };
      const resNet = await deleteCustomerFromStorage(uuid, netFailFetch);
      assert.equal(resNet.ok, false);
      assert.equal(resNet.code, 'NETWORK_ERROR');
    });
  });
});
