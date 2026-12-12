import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createJwtToken } from "@/lib/auth/jwt";
import { canAccessRoute } from "@/lib/auth/navigation-access";
import { evaluateOrderProcessGuard } from "@/lib/invoice-order-helpers";
import { validateQuotationForm } from "@/lib/quotation-form-validation";
import { initialPermintaan } from "@/lib/data/mock-permintaan-data";
import {
  GET as getProductByIdRoute,
  PATCH as patchProductByIdRoute,
  DELETE as deleteProductByIdRoute,
} from "@/app/api/m4/v1/products/[id]/route";
import { GET as getCustomerByIdRoute } from "@/app/api/m4/v1/customers/[id]/route";
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_PARTNER_PRODUK_ID,
} from "@/lib/services/partner-directory";

const SPEC_JARGON_REGEX = /\b(?:BR-\d+|M4-US\d*|UC-\d+|FR-\d+|NFR-\d+)\b/i;

function assertCleanBusinessMessage(message?: string | null) {
  assert.ok(message && message.trim().length > 0, "Pesan error tidak boleh kosong");
  assert.equal(
    SPEC_JARGON_REGEX.test(message),
    false,
    `Pesan sistem tidak boleh membocorkan kode PRD/BRD: "${message}"`
  );
}

describe("Isolasi Lintas Role & Lintas Partner + Pesan Sistem Bebas Kode PRD/BRD", () => {
  const createdProductIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdPartnerIds: string[] = [];

  after(async () => {
    if (createdProductIds.length > 0) {
      await prisma.products_services.deleteMany({ where: { id: { in: createdProductIds } } });
    }
    if (createdCustomerIds.length > 0) {
      await prisma.customers.deleteMany({ where: { id: { in: createdCustomerIds } } });
    }
    if (createdPartnerIds.length > 0) {
      await prisma.partner_profiles.deleteMany({ where: { partner_id: { in: createdPartnerIds } } });
    }
  });

  it("pesan route guard, order guard, dan validasi penawaran bebas kode dokumen PRD/BRD", () => {
    const dPermintaan = canAccessRoute("PARTNER_PRODUCT", "/permintaan", "produk");
    assert.equal(dPermintaan.allowed, false);
    assertCleanBusinessMessage(dPermintaan.reason);

    const dPenawaran = canAccessRoute("PARTNER_PRODUCT", "/penawaran/tambah", "produk");
    assert.equal(dPenawaran.allowed, false);
    assertCleanBusinessMessage(dPenawaran.reason);

    const dAdmin = canAccessRoute("ADMIN", "/invoice", null);
    assert.equal(dAdmin.allowed, false);
    assertCleanBusinessMessage(dAdmin.reason);

    const orderGuard = evaluateOrderProcessGuard({ status: "selesai" });
    assertCleanBusinessMessage(orderGuard.reason);

    const offeredPermintaan = initialPermintaan.find((p) => p.status === "Sudah ditawarkan")!;
    const dupRes = validateQuotationForm({
      permintaanData: offeredPermintaan,
      selectedCustomerId: "CUST-001",
      items: [{ product_service_id: "ITEM-002", name: "Jasa Web", quantity: 1, unit_price: 100000, subtotal: 100000, category: "Jasa" }],
    });
    assertCleanBusinessMessage(dupRes.errorMessage);
  });

  it("menolak akses GET/PATCH/DELETE lintas role (Produk <-> Jasa) & lintas partner dengan 403 profesional", async () => {
    const secondProductPartnerId = randomUUID();
    const secondProductUserId = randomUUID();
    const secondServicePartnerId = randomUUID();
    const secondServiceUserId = randomUUID();
    createdPartnerIds.push(secondProductPartnerId, secondServicePartnerId);

    await prisma.partner_profiles.createMany({
      data: [
        { partner_id: secondProductPartnerId, user_id: secondProductUserId, tipe_usaha: "produk", is_verified: true },
        { partner_id: secondServicePartnerId, user_id: secondServiceUserId, tipe_usaha: "jasa", is_verified: true },
      ],
    });

    const otherPartnerProduct = await prisma.products_services.create({
      data: {
        partner_id: secondProductPartnerId,
        sku: `PRD-ISO-${Date.now().toString().slice(-6)}`,
        name: "Produk Partner Lain Uji Isolasi",
        type: "PRODUCT",
        price: "250000.00",
        unit: "Unit",
        stock: 10,
        is_active: true,
      },
    });
    const otherPartnerService = await prisma.products_services.create({
      data: {
        partner_id: secondServicePartnerId,
        sku: `SRV-ISO-${Date.now().toString().slice(-6)}`,
        name: "Jasa Partner Lain Uji Isolasi",
        type: "SERVICE",
        price: "750000.00",
        unit: "Paket",
        stock: 0,
        is_active: true,
      },
    });
    const otherPartnerCustomer = await prisma.customers.create({
      data: {
        partner_id: secondProductPartnerId,
        name: "Pelanggan Partner Lain Uji Isolasi",
        phone: `0819${Date.now().toString().slice(-8)}`,
      },
    });
    createdProductIds.push(otherPartnerProduct.id, otherPartnerService.id);
    createdCustomerIds.push(otherPartnerCustomer.id);

    const tokenProductA = await createJwtToken({
      sub: "10000000-0000-0000-0000-000000000002",
      role: "partner",
      partner_id: SEEDED_PARTNER_PRODUK_ID,
    });
    const tokenServiceA = await createJwtToken({
      sub: "10000000-0000-0000-0000-000000000001",
      role: "partner",
      partner_id: SEEDED_PARTNER_JASA_ID,
    });

    // 1. Partner Jasa menembak Produk barang -> 403 spesifik Partner Produk
    const svcHitProd = await getProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerProduct.id}`, {
        headers: { Authorization: `Bearer ${tokenServiceA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerProduct.id }) }
    );
    assert.equal(svcHitProd.status, 403);
    const svcHitProdJson = await svcHitProd.json();
    assertCleanBusinessMessage(svcHitProdJson.error?.message);
    assert.ok(String(svcHitProdJson.error?.message).includes("Partner Produk"));

    // 2. Partner Produk menembak Layanan Jasa -> 403 spesifik Partner Jasa
    const prodHitSvc = await getProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerService.id}`, {
        headers: { Authorization: `Bearer ${tokenProductA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerService.id }) }
    );
    assert.equal(prodHitSvc.status, 403);
    const prodHitSvcJson = await prodHitSvc.json();
    assertCleanBusinessMessage(prodHitSvcJson.error?.message);
    assert.ok(String(prodHitSvcJson.error?.message).includes("Partner Jasa"));

    // 3. Partner Produk A menembak Produk milik Partner Produk B -> 403 (GET, PATCH, DELETE)
    const prodAHitProdB = await getProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerProduct.id}`, {
        headers: { Authorization: `Bearer ${tokenProductA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerProduct.id }) }
    );
    assert.equal(prodAHitProdB.status, 403);
    const prodAHitProdBJson = await prodAHitProdB.json();
    assertCleanBusinessMessage(prodAHitProdBJson.error?.message);
    assert.ok(String(prodAHitProdBJson.error?.message).toLowerCase().includes("partner lain"));

    const prodAPatchProdB = await patchProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerProduct.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${tokenProductA}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Coba Ubah" }),
      }),
      { params: Promise.resolve({ id: otherPartnerProduct.id }) }
    );
    assert.equal(prodAPatchProdB.status, 403);

    const prodADeleteProdB = await deleteProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerProduct.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenProductA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerProduct.id }) }
    );
    assert.equal(prodADeleteProdB.status, 403);

    // 4. Partner Jasa A menembak Jasa milik Partner Jasa B -> 403
    const svcAHitSvcB = await getProductByIdRoute(
      new Request(`http://localhost/api/m4/v1/products/${otherPartnerService.id}`, {
        headers: { Authorization: `Bearer ${tokenServiceA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerService.id }) }
    );
    assert.equal(svcAHitSvcB.status, 403);
    const svcAHitSvcBJson = await svcAHitSvcB.json();
    assertCleanBusinessMessage(svcAHitSvcBJson.error?.message);
    assert.ok(String(svcAHitSvcBJson.error?.message).toLowerCase().includes("partner lain"));

    // 5. Partner Produk A menembak Pelanggan milik Partner Produk B -> 403
    const prodAHitCustB = await getCustomerByIdRoute(
      new Request(`http://localhost/api/m4/v1/customers/${otherPartnerCustomer.id}`, {
        headers: { Authorization: `Bearer ${tokenProductA}` },
      }),
      { params: Promise.resolve({ id: otherPartnerCustomer.id }) }
    );
    assert.equal(prodAHitCustB.status, 403);
    const prodAHitCustBJson = await prodAHitCustB.json();
    assertCleanBusinessMessage(prodAHitCustBJson.error?.message);
    assert.ok(String(prodAHitCustBJson.error?.message).toLowerCase().includes("partner lain"));
  });
});
