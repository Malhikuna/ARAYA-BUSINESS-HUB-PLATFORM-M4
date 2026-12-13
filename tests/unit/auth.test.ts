import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { verifyJwt, createJwtToken } from '../../src/lib/auth/jwt';
import { isPublicPath, getAllowedRolesForPath, isRoleAuthorized } from '../../src/lib/auth/rbac';
import { createAuthErrorResponse, sanitizeServerErrorMessage } from '../../src/lib/auth/response';
import { proxy } from '../../src/proxy';

describe('Auth & RBAC Test Suite (Task T-05 / PRO-44 - Panduan Integrasi v1.0)', () => {
  describe('1. JWT & Mock Token Verification', () => {
    it('harus menerima preset token mock-admin-token', async () => {
      const result = await verifyJwt('mock-admin-token');
      assert.equal(result.valid, true);
      assert.equal(result.payload?.role, 'Admin');
      assert.equal(result.payload?.sub, 'usr_mock_admin_001');
    });

    it('harus menerima preset token mock-partner-token beserta partner_id', async () => {
      const result = await verifyJwt('mock-partner-token');
      assert.equal(result.valid, true);
      assert.equal(result.payload?.role, 'Partner');
      assert.equal(result.payload?.partner_id, 'ptr_01J9ZN5R1D');
    });

    it('harus menolak mock-customer-token dan JWT role Customer (v4.2 tanpa login Customer di M4)', async () => {
      const mockResult = await verifyJwt('mock-customer-token');
      assert.equal(mockResult.valid, false);

      const signedCustomerToken = await createJwtToken({ sub: 'usr_cust_01', role: 'Customer' });
      const signedResult = await verifyJwt(signedCustomerToken);
      assert.equal(signedResult.valid, false);
    });

    it('harus berhasil memverifikasi token M1 dengan format user_id dan role kasir', async () => {
      const token = await createJwtToken({
        user_id: 42,
        role: 'kasir',
        name: 'Rani Kusumawati',
        unit_usaha_id: 3,
      });

      const result = await verifyJwt(token);
      assert.equal(result.valid, true);
      assert.equal(result.payload?.user_id, 42);
      assert.equal(result.payload?.sub, '42');
      assert.equal(result.payload?.role, 'kasir');
    });

    it('harus berhasil memverifikasi token M1 v1.1.0 dengan role administrator dan is_super_admin', async () => {
      const token = await createJwtToken({
        user_id: 42,
        name: 'Rani Kusumawati',
        role: 'administrator',
        division: 'pusat',
        partner_id: null,
        unit_usaha_id: null,
        is_super_admin: true,
      });

      const result = await verifyJwt(token);
      assert.equal(result.valid, true);
      assert.equal(result.payload?.sub, '42');
      assert.equal(result.payload?.role, 'administrator');
      assert.equal(result.payload?.is_super_admin, true);

      const adminRoles = getAllowedRolesForPath('/api/m4/v1/products');
      assert.equal(isRoleAuthorized('administrator', adminRoles), true);
      assert.equal(isRoleAuthorized('super_admin', adminRoles), true);

      const dashboardRoles = getAllowedRolesForPath('/api/m4/v1/dashboard-summary');
      assert.equal(isRoleAuthorized('manajer', dashboardRoles), true);
    });

    it('harus berhasil memverifikasi signed token baru HMAC-SHA256', async () => {
      const token = await createJwtToken({
        sub: 'usr_new_001',
        role: 'Admin',
        email: 'tester@unpas.ac.id',
      });

      const result = await verifyJwt(token);
      assert.equal(result.valid, true);
      assert.equal(result.payload?.sub, 'usr_new_001');
      assert.equal(result.payload?.role, 'Admin');
    });

    it('harus menolak token dengan signature yang diubah / dipalsukan', async () => {
      const validToken = await createJwtToken({ sub: 'usr_01', role: 'Partner' });
      const [h, p] = validToken.split('.');
      const tamperedToken = `${h}.${p}.invalidSignature123`;

      const result = await verifyJwt(tamperedToken);
      assert.equal(result.valid, false);
      assert.match(result.error ?? '', /tanda tangan/i);
    });

    it('harus menolak token yang telah kedaluwarsa (expired)', async () => {
      // Buat token dengan masa berlaku negatif (-10 detik)
      const expiredToken = await createJwtToken(
        { sub: 'usr_02', role: 'Partner' },
        undefined,
        -10
      );

      const result = await verifyJwt(expiredToken);
      assert.equal(result.valid, false);
      assert.match(result.error ?? '', /kedaluwarsa/i);
    });

    it('harus menolak string kosong atau token bukan JWT 3 bagian', async () => {
      const res1 = await verifyJwt('');
      assert.equal(res1.valid, false);

      const res2 = await verifyJwt('invalid.token');
      assert.equal(res2.valid, false);
    });
  });

  describe('2. RBAC Rules & Path Checker', () => {
    it('harus mengenali endpoint webhook payment, dokumentasi, dan GET katalog produk sebagai rute publik', () => {
      assert.equal(isPublicPath('/api/m4/v1/webhooks/payments/midtrans'), true);
      assert.equal(isPublicPath('/api/m4/v1/health'), true);
      assert.equal(isPublicPath('/api/m4/v1/docs'), true);
      assert.equal(isPublicPath('/api/v1/webhooks/payments/midtrans'), true);
      assert.equal(isPublicPath('/api/m4/v1/products', 'GET'), true);
      assert.equal(isPublicPath('/api/m4/v1/products/123', 'GET'), true);
      assert.equal(isPublicPath('/api/m4/v1/products', 'POST'), false);
      assert.equal(isPublicPath('/api/m4/v1/orders'), false);
      assert.equal(isPublicPath('/api/m4/v1/track/48293615', 'GET'), false);
      assert.equal(isPublicPath('/api/m4/v1/checkouts', 'POST'), false);
    });

    it('harus memblokir Admin dan Customer pada seluruh rute transaksi dan hanya mengizinkan Partner (BR-03)', () => {
      const txPaths = [
        '/api/m4/v1/orders',
        '/api/m4/v1/orders/ord-1/status',
        '/api/m4/v1/invoices',
        '/api/m4/v1/invoices/inv-1/send',
        '/api/m4/v1/quotations',
        '/api/m4/v1/quotations/quo-1/approve',
        '/api/m4/v1/service-requests',
      ];
      for (const path of txPaths) {
        const allowed = getAllowedRolesForPath(path);
        assert.ok(allowed, `Aturan RBAC harus ada untuk ${path}`);
        assert.equal(isRoleAuthorized('Partner', allowed), true, `Partner harus diizinkan di ${path}`);
        assert.equal(isRoleAuthorized('Admin', allowed), false, `Admin harus ditolak di ${path}`);
        assert.equal(isRoleAuthorized('Customer', allowed), false, `Customer harus ditolak di ${path}`);
      }
    });

    it('harus mengizinkan Admin dan Partner untuk rute master produk & pelanggan', () => {
      const productRoles = getAllowedRolesForPath('/api/m4/v1/products');
      assert.ok(productRoles);
      assert.equal(isRoleAuthorized('Admin', productRoles), true);
      assert.equal(isRoleAuthorized('admin', productRoles), true);
      assert.equal(isRoleAuthorized('Partner', productRoles), true);
      assert.equal(isRoleAuthorized('partner', productRoles), true);
    });
  });

  describe('3. Proxy / Middleware Interception', () => {
    it('harus mengembalikan 401 UNAUTHENTICATED dengan amplop standar jika request non-publik tanpa token', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
      });
      const res = await proxy(req);

      assert.equal(res.status, 401);
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'UNAUTHENTICATED');
      assert.ok(res.headers.get('x-request-id')?.startsWith('req_'));
    });

    it('harus meloloskan GET /api/m4/v1/products secara publik tanpa token untuk katalog Modul 5', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/products', {
        method: 'GET',
      });
      const res = await proxy(req);

      assert.equal(res.status, 200);
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
      assert.ok(res.headers.get('x-request-id'));
    });

    it('harus mengembalikan 401 jika token invalid', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/products', {
        method: 'POST',
        headers: { authorization: 'Bearer token-ngawur-123' },
      });
      const res = await proxy(req);

      assert.equal(res.status, 401);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.equal(json.error.code, 'UNAUTHENTICATED');
    });

    it('harus mengembalikan 403 FORBIDDEN jika Partner mengakses rute khusus Admin atau Admin mengakses rute transaksi (BR-03)', async () => {
      const partnerOnAdminReq = new NextRequest('http://localhost:3000/api/m4/v1/admin/tax-settings', {
        headers: { authorization: 'Bearer mock-partner-token' },
      });
      const partnerOnAdminRes = await proxy(partnerOnAdminReq);
      assert.equal(partnerOnAdminRes.status, 403);
      const partnerJson = await partnerOnAdminRes.json();
      assert.equal(partnerJson.success, false);
      assert.equal(partnerJson.error.code, 'FORBIDDEN');
      assert.match(partnerJson.error.message, /tidak memiliki izin/i);

      for (const txUrl of [
        'http://localhost:3000/api/m4/v1/invoices',
        'http://localhost:3000/api/m4/v1/orders',
        'http://localhost:3000/api/m4/v1/quotations',
        'http://localhost:3000/api/m4/v1/service-requests',
      ]) {
        const adminTxRes = await proxy(
          new NextRequest(txUrl, { headers: { authorization: 'Bearer mock-admin-token' } })
        );
        assert.equal(adminTxRes.status, 403, `Admin harus mendapat 403 pada ${txUrl}`);
      }
    });

    it('harus meloloskan rute publik tanpa token dan menyertakan x-request-id', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/webhooks/payments/midtrans');
      const res = await proxy(req);

      assert.equal(res.status, 200);
      assert.ok(res.headers.get('x-request-id'));
    });

    it('harus meloloskan Partner yang valid dan meneruskan header internal', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/products', {
        headers: { authorization: 'Bearer mock-partner-token' },
      });
      const res = await proxy(req);

      assert.equal(res.status, 200);
      assert.ok(res.headers.get('x-request-id'));
    });

    it('harus meloloskan panggilan antarmodul via X-Service-Key tanpa token pengguna', async () => {
      const req = new NextRequest('http://localhost:3000/api/m4/v1/events', {
        headers: { 'x-service-key': 'araya-m4-service-key-2026' },
      });
      const res = await proxy(req);

      assert.equal(res.status, 200);
      assert.ok(res.headers.get('x-request-id'));

      // /track/[kode] & /checkouts wajib X-Service-Key (tanpa key -> 401, JWT -> 403, X-Service-Key -> 200)
      const trackNoKey = await proxy(new NextRequest('http://localhost:3000/api/m4/v1/track/48293615'));
      assert.equal(trackNoKey.status, 401);
      const trackJwt = await proxy(
        new NextRequest('http://localhost:3000/api/m4/v1/track/48293615', {
          headers: { authorization: 'Bearer mock-partner-token' },
        })
      );
      assert.equal(trackJwt.status, 403);
      const trackKey = await proxy(
        new NextRequest('http://localhost:3000/api/m4/v1/track/48293615', {
          headers: { 'x-service-key': 'araya-m4-service-key-2026' },
        })
      );
      assert.equal(trackKey.status, 200);

      // A3: X-Service-Key tidak boleh bypass ke CRUD master /customers, POST /products, atau GET /service-requests
      const blockedCust = await proxy(
        new NextRequest('http://localhost:3000/api/m4/v1/customers', {
          headers: { 'x-service-key': 'araya-m4-service-key-2026' },
        })
      );
      assert.equal(blockedCust.status, 401);
      const blockedGetSr = await proxy(
        new NextRequest('http://localhost:3000/api/m4/v1/service-requests', {
          method: 'GET',
          headers: { 'x-service-key': 'araya-m4-service-key-2026' },
        })
      );
      assert.equal(blockedGetSr.status, 401);
    });
  });

  describe('4. Sanitasi Error 500 & Panduan Docker Lokal', () => {
    it('mengubah raw Prisma/Turbopack 5433 menjadi pesan Docker belum menyala di dev dan pesan generik aman di production', async () => {
      const rawPrismaErr =
        "Invalid `__TURBOPACK__imported__module__` invocation in D:\\Proyek\\chunks\\route.js\nCan't reach database server at 127.0.0.1:5433";

      const devMsg = sanitizeServerErrorMessage(rawPrismaErr, false);
      assert.match(devMsg, /Docker \(port 5433\) belum menyala/i);
      assert.equal(devMsg.includes('TURBOPACK'), false);
      assert.equal(devMsg.includes('D:\\Proyek'), false);

      const prodMsg = sanitizeServerErrorMessage(rawPrismaErr, true);
      assert.match(prodMsg, /Layanan sedang mengalami gangguan sementara/i);
      assert.equal(prodMsg.includes('5433'), false);
      assert.equal(prodMsg.includes('Docker'), false);
      assert.equal(/database/i.test(prodMsg), false);

      const res = createAuthErrorResponse('INTERNAL_SERVER_ERROR', rawPrismaErr, 'req_test123', 500);
      const json = await res.json();
      assert.equal(json.error.message.includes('TURBOPACK'), false);
    });
  });
});
