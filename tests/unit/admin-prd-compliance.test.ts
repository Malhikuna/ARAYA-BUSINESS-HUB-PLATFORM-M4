import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../../src/lib/prisma';
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
  SEEDED_PARTNER_UNVERIFIED_ID,
} from '../../src/lib/services/partner-directory';
import { GET as getProductsHandler, POST as createProductHandler } from '../../src/app/api/m4/v1/products/route';
import { GET as getProductByIdHandler, PATCH as updateProductHandler } from '../../src/app/api/m4/v1/products/[id]/route';
import { GET as getCustomersHandler, POST as createCustomerHandler } from '../../src/app/api/m4/v1/customers/route';
import { GET as getCustomerByIdHandler, PATCH as updateCustomerHandler } from '../../src/app/api/m4/v1/customers/[id]/route';
import { GET as getVerifiedPartnersHandler } from '../../src/app/api/m4/v1/partners/verified/route';
import { GET as getDashboardSummaryHandler } from '../../src/app/api/m4/v1/dashboard-summary/route';
import { buildProductReportPdfBytes } from '../../src/lib/export-product-pdf';
import { buildCustomerReportPdfBytes } from '../../src/lib/export-customer-pdf';

const ADMIN_HEADERS = {
  'Content-Type': 'application/json',
  authorization: 'Bearer mock-admin-token',
};

describe('Administrator Penjualan PRD v4.2 Compliance Suite', () => {
  it('POST /products menegakkan partner_id (422), auto-type & auto-SKU (BR-02/A6), serta mengunci partner_id & SKU saat PATCH (B4)', async () => {
    const stamp = Date.now();
    const createdIds: string[] = [];

    try {
      // 1. Tanpa partner_id -> 422
      const missingPartnerRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            name: 'Produk Tanpa Partner',
            description: 'Deskripsi produk tanpa partner minimal sepuluh karakter.',
            type: 'PRODUCT',
            price: '150000.00',
          }),
        })
      );
      assert.equal(missingPartnerRes.status, 422);

      // 1b. partner_id format non-UUID -> 422 (B4)
      const invalidUuidRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: 'bukan-uuid',
            name: 'Produk Partner Invalid',
            description: 'Deskripsi produk partner invalid minimal sepuluh karakter.',
            price: '150000.00',
          }),
        })
      );
      assert.equal(invalidUuidRes.status, 422);

      // 2. Partner belum terverifikasi -> 422
      const unverifiedRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_UNVERIFIED_ID,
            name: 'Produk Partner Unverified',
            description: 'Deskripsi produk unverified minimal sepuluh karakter.',
            type: 'PRODUCT',
            price: '150000.00',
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
            description: 'Deskripsi jasa salah partner minimal sepuluh karakter.',
            type: 'SERVICE',
            price: '350000.00',
          }),
        })
      );
      assert.equal(mismatchRes.status, 422);

      // 4. Valid verified Partner Produk TANPA type & TANPA sku -> otomatis PRODUCT + SKU PRD- (BR-02 & A6)
      const validRes = await createProductHandler(
        new Request('http://localhost:3000/api/m4/v1/products', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_PRODUK_ID,
            name: `Produk Valid Admin ${String(stamp).slice(-4)}`,
            description: 'Deskripsi produk valid admin minimal sepuluh huruf.',
            price: '250000.00',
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
      assert.match(validJson.data.sku, /^PRD-\d{6}-\d{4}$/);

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

      // 6. PATCH menyertakan partner_id non-UUID & sku baru -> 200 tetapi partner_id & sku diabaikan/terkunci (B4 & A6)
      const okPatchRes = await updateProductHandler(
        new Request(`http://localhost:3000/api/m4/v1/products/${validJson.data.id}`, {
          method: 'PATCH',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            name: 'Produk Valid Admin Revisi',
            type: 'PRODUCT',
            partner_id: 'non-uuid-ignored',
            sku: 'PRD-HACK-9999',
          }),
        }),
        { params: Promise.resolve({ id: validJson.data.id }) }
      );
      assert.equal(okPatchRes.status, 200);
      const patchedJson = await okPatchRes.json();
      assert.equal(patchedJson.data.name, 'Produk Valid Admin Revisi');
      assert.equal(patchedJson.data.partner_id, SEEDED_PARTNER_PRODUK_ID);
      assert.equal(patchedJson.data.sku, validJson.data.sku);
      assert.equal(patchedJson.data.type, 'PRODUCT');
      assert.equal(patchedJson.data.stock, 12);
    } finally {
      if (createdIds.length > 0) {
        await prisma.products_services.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });

  it('POST /customers menolak Admin tanpa partner_id, non-UUID, atau partner belum terverifikasi (422) & mengunci partner_id saat PATCH', async () => {
    const uniquePhone = `+62817${String(Date.now()).slice(-7)}`;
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

      const nonUuidPartnerRes = await createCustomerHandler(
        new Request('http://localhost:3000/api/m4/v1/customers', {
          method: 'POST',
          headers: ADMIN_HEADERS,
          body: JSON.stringify({
            partner_id: 'not-a-uuid',
            name: 'PT Partner Non UUID',
            phone: uniquePhone,
          }),
        })
      );
      assert.equal(nonUuidPartnerRes.status, 422);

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

  it('GET /api/m4/v1/partners/verified wajib autentikasi (401) & mengembalikan daftar partner terverifikasi beserta nama_usaha (B2)', async () => {
    const unauth = await getVerifiedPartnersHandler(
      new Request('http://localhost:3000/api/m4/v1/partners/verified')
    );
    assert.equal(unauth.status, 401);

    const authRes = await getVerifiedPartnersHandler(
      new Request('http://localhost:3000/api/m4/v1/partners/verified', {
        headers: { authorization: 'Bearer mock-admin-token' },
      })
    );
    assert.equal(authRes.status, 200);
    const json = await authRes.json();
    assert.equal(json.success, true);
    assert.ok(Array.isArray(json.data) && json.data.length >= 2);
    assert.ok(json.data.every((p: { is_verified: boolean; nama_usaha: string }) => p.is_verified && Boolean(p.nama_usaha)));
    assert.equal(
      json.data.some((p: { partner_id: string }) => p.partner_id === SEEDED_PARTNER_UNVERIFIED_ID),
      false
    );
  });

  it('Ekspor PDF Katalog & Pelanggan mode Administrator menyertakan kolom Partner dan filter Partner (B1)', () => {
    const prodPdf = new TextDecoder('latin1').decode(
      buildProductReportPdfBytes({
        products: [
          {
            id: '1',
            partnerId: SEEDED_PARTNER_PRODUK_ID,
            sku: 'PRD-202612-1001',
            name: 'Router Kantor',
            category: 'Produk',
            price: '1250000.00',
            description: 'Router jaringan dual band',
            status: 'Aktif',
            stock: 10,
            unit: 'Unit',
          },
        ],
        totalCount: 1,
        activeCount: 1,
        businessMode: 'Semua',
        isAdmin: true,
        selectedPartnerId: SEEDED_PARTNER_PRODUK_ID,
        selectedCategory: 'Semua kategori',
        selectedStatus: 'Semua status',
        searchTerm: '',
      })
    );
    assert.ok(prodPdf.includes('Partner: Mitra Retail Nusantara'));
    assert.ok(prodPdf.includes('Mitra Retail'));

    const custPdf = new TextDecoder('latin1').decode(
      buildCustomerReportPdfBytes({
        customers: [
          {
            id: 'c1',
            partnerId: SEEDED_PARTNER_JASA_ID,
            name: 'PT Sinar Maju',
            initials: 'SM',
            avatarBg: 'bg-blue-100',
            phone: '+6281234567890',
            email: 'halo@sinarmaju.id',
            address: 'Jl. Dago No. 1, Bandung',
            city: 'Bandung',
          },
        ],
        totalRegistered: 1,
        activeCustomers: 1,
        searchTerm: '',
        isAdmin: true,
        selectedPartnerId: SEEDED_PARTNER_JASA_ID,
      })
    );
    assert.ok(custPdf.includes('Partner: Studio Kreasi Mandiri'));
    assert.ok(/nomor whatsapp/i.test(custPdf));
    assert.ok(custPdf.includes('Studio Kreasi'));
  });

  it('Minor guards: non-UUID 404/empty, Partner Jasa search tidak cocok SKU (TB-06), derived customer source, & GET /dashboard-summary (K-03)', async () => {
    const badProd = await getProductByIdHandler(
      new Request('http://localhost:3000/api/m4/v1/products/not-a-uuid'),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    );
    assert.equal(badProd.status, 404);

    const badCust = await getCustomerByIdHandler(
      new Request('http://localhost:3000/api/m4/v1/customers/not-a-uuid', { headers: ADMIN_HEADERS }),
      { params: Promise.resolve({ id: 'not-a-uuid' }) }
    );
    assert.equal(badCust.status, 404);

    const badPartnerList = await getProductsHandler(
      new Request('http://localhost:3000/api/m4/v1/products?partner_id=not-uuid', { headers: ADMIN_HEADERS })
    );
    assert.equal(badPartnerList.status, 200);
    assert.equal((await badPartnerList.json()).data.length, 0);

    // TB-06: Partner Jasa mencari kode SKU SRV- tidak boleh mengembalikan item
    const jasaSkuSearch = await getProductsHandler(
      new Request('http://localhost:3000/api/m4/v1/products?search=SRV-CONS-001', {
        headers: { authorization: 'Bearer mock-partner-token' },
      })
    );
    assert.equal(jasaSkuSearch.status, 200);
    assert.equal((await jasaSkuSearch.json()).data.length, 0);

    // Derived customer source (Input partner / Permintaan jasa / Checkout katalog)
    const custList = await getCustomersHandler(
      new Request('http://localhost:3000/api/m4/v1/customers?limit=20', { headers: ADMIN_HEADERS })
    );
    assert.equal(custList.status, 200);
    const custJson = await custList.json();
    assert.ok(
      custJson.data.every((c: { source?: string }) =>
        ['Input partner', 'Permintaan jasa', 'Checkout katalog'].includes(String(c.source))
      )
    );

    // GET /api/m4/v1/dashboard-summary (K-03 / BRQ-14)
    const unauthDash = await getDashboardSummaryHandler(
      new Request('http://localhost:3000/api/m4/v1/dashboard-summary')
    );
    assert.equal(unauthDash.status, 401);

    const m2Dash = await getDashboardSummaryHandler(
      new Request('http://localhost:3000/api/m4/v1/dashboard-summary', {
        headers: { 'x-service-key': 'araya-m4-service-key-2026' },
      })
    );
    assert.equal(m2Dash.status, 200);
    const m2Json = await m2Dash.json();
    assert.equal(m2Json.success, true);
    assert.equal(typeof m2Json.data.total_products, 'number');
    assert.match(m2Json.data.total_revenue, /^\d+\.\d{2}$/);

    const partnerDash = await getDashboardSummaryHandler(
      new Request('http://localhost:3000/api/m4/v1/dashboard-summary', {
        headers: { authorization: 'Bearer mock-partner-token' },
      })
    );
    assert.equal(partnerDash.status, 200);
    assert.equal((await partnerDash.json()).data.partner_id, SEEDED_PARTNER_JASA_ID);
  });
});
