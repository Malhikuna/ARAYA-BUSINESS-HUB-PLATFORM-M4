import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from '../../src/lib/services/partner-directory';
import { validateCustomerInput, CustomerValidationError } from '../../src/lib/services/customer.service';
import { GET as getCustomersHandler, POST as createCustomerHandler } from '../../src/app/api/m4/v1/customers/route';
import { GET as getCustomerByIdHandler } from '../../src/app/api/m4/v1/customers/[id]/route';

describe('Customer API & Validation Test Suite (M4-US1 / PRO-13)', () => {
  describe('1. Validasi Field Wajib (CustomerInput)', () => {
    it('harus menolak jika nama kosong', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: '',
            email: 'test@example.com',
            phone: '08123456789',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.equal(err.fields.name, 'Nama pelanggan wajib diisi.');
          return true;
        },
      );
    });

    it('harus menolak jika nama pelanggan hanya berupa angka', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: '787878787878',
            email: 'test@example.com',
            phone: '08123456789',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.equal(err.fields.name, 'Nama pelanggan tidak boleh hanya berupa angka.');
          return true;
        },
      );
    });

    it('harus menolak jika nama pelanggan kurang dari 3 karakter', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: 'PT',
            email: 'test@example.com',
            phone: '08123456789',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.equal(err.fields.name, 'Nama pelanggan minimal 3 karakter.');
          return true;
        },
      );
    });

    it('harus menolak jika format email tidak valid', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: 'PT Contoh',
            email: 'bukan-email-valid',
            phone: '08123456789',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.equal(err.fields.email, 'Format email pelanggan tidak valid.');
          return true;
        },
      );
    });

    it('harus menolak jika nomor telepon kurang dari 10 digit atau kosong', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: 'PT Contoh',
            email: 'valid@example.com',
            phone: '123',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.ok(err.fields.phone.includes('minimal 10 digit'));
          return true;
        },
      );
    });

    it('harus menolak jika nomor telepon lebih dari 14 digit', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: 'PT Contoh',
            email: 'valid@example.com',
            phone: '+628123456789012',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.ok(err.fields.phone.includes('maksimal 14 digit'));
          return true;
        },
      );
    });

    it('harus menolak jika nomor telepon mengandung spasi', () => {
      assert.throws(
        () => {
          validateCustomerInput({
            name: 'PT Contoh',
            email: 'valid@example.com',
            phone: '08 11 98 76 785',
          });
        },
        (err: unknown) => {
          assert.ok(err instanceof CustomerValidationError);
          assert.equal(err.fields.phone, 'Nomor telepon tidak boleh mengandung spasi.');
          return true;
        },
      );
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
    it('POST /api/m4/v1/customers harus menolak payload kosong dengan 400', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const res = await createCustomerHandler(req);
      assert.equal(res.status, 400);

      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'VALIDATION_ERROR');
      assert.ok(json.error.fields.name);
      assert.ok(json.error.fields.phone);
      assert.equal(json.error.fields.email, undefined);
    });

    it('POST /api/m4/v1/customers mengizinkan email kosong/duplikat dan membatasi duplikasi pada (partner_id, phone)', async () => {
      const uniquePhone = `0819${String(Date.now()).slice(-8)}`;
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
              phone: `0818${String(Date.now() + 1).slice(-8)}`,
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
      const req = new Request('http://localhost:3000/api/m4/v1/customers?page=1&limit=5');
      const res = await getCustomersHandler(req);

      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(Array.isArray(json.data));
      assert.ok(json.meta);
      assert.ok(json.meta.total >= 3);
    });

    it('GET /api/m4/v1/customers/[id] harus mengembalikan 404 jika ID pelanggan tidak ditemukan', async () => {
      const req = new Request('http://localhost:3000/api/m4/v1/customers/00000000-0000-0000-0000-000000000999');
      const res = await getCustomerByIdHandler(req, {
        params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000999' }),
      });

      assert.equal(res.status, 404);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'CUSTOMER_NOT_FOUND');
    });
  });
});
