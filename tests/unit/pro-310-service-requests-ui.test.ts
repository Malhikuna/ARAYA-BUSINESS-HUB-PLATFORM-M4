import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyLocalQuotationOverlayToRequests,
  fetchServiceRequestsFromApi,
  mapDbServiceRequestToPermintaan,
  mergeServiceRequestsWithLocal,
  buildCreateQuotationHref,
  resolveBearerHeader,
  resolveLinkedQuotationLink,
  resolvePermintaanProgress,
  isUuid,
} from "@/lib/data/service-requests-api";
import { POST as createServiceRequestRoute } from "@/app/api/m4/v1/service-requests/route";
import { GET as getServiceRequestByIdRoute } from "@/app/api/m4/v1/service-requests/[id]/route";
import { prisma } from "@/lib/prisma";
import { SEEDED_PARTNER_JASA_ID } from "@/lib/services/service-request.service";

describe("PRO-310: Mapper & helper Permintaan Jasa (M4-US3-AC1 & AC2)", () => {
  it("memetakan baris API service_requests berstatus 'baru' dan 'sudah_ditawarkan' dengan akurat", () => {
    const rowBaru = mapDbServiceRequestToPermintaan({
      id: "11111111-2222-4333-8444-555555555555",
      request_number: "PMT-202611-0007",
      partner_id: SEEDED_PARTNER_JASA_ID,
      product_service_id: "5636e579-0e5e-4b70-9ac6-06802ea76811",
      customer_name: "PT Nusantara Jaya",
      customer_email: "info@nusantara.co.id",
      customer_phone: "081234567890",
      title: "Audit Pajak Tahunan",
      description: "Pendampingan SPT badan.",
      status: "baru",
      created_at: "2026-11-22T09:15:00.000Z",
      products_services: {
        id: "5636e579-0e5e-4b70-9ac6-06802ea76811",
        name: "Jasa Audit Sistem Informasi & Keamanan Siber",
      },
    });

    assert.equal(isUuid(rowBaru.id), true);
    assert.equal(rowBaru.displayCode, "PMT-202611-0007");
    assert.equal(rowBaru.requestNumber, "PMT-202611-0007");
    assert.equal(rowBaru.productServiceId, "5636e579-0e5e-4b70-9ac6-06802ea76811");
    assert.equal(rowBaru.serviceName, "Jasa Audit Sistem Informasi & Keamanan Siber");
    assert.equal(rowBaru.serviceCode, "");
    assert.equal(rowBaru.status, "Baru");
    assert.equal(rowBaru.customerName, "PT Nusantara Jaya");
    assert.equal(rowBaru.whatsapp, "+62 812 3456 7890");
    assert.equal(
      buildCreateQuotationHref(rowBaru),
      "/penawaran/tambah?request_id=11111111-2222-4333-8444-555555555555"
    );

    const rowOffered = mapDbServiceRequestToPermintaan({
      id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      partner_id: SEEDED_PARTNER_JASA_ID,
      customer_name: "CV Karya Mandiri",
      customer_email: "halo@karyamandiri.id",
      customer_phone: "081322110045",
      title: "Desain Identitas Brand",
      status: "sudah_ditawarkan",
      created_at: "2026-11-22T10:30:00.000Z",
      quotations: {
        id: "99999999-8888-4777-8666-555555555555",
        quotation_number: "PNW-202611-0009",
        status: "draf",
      },
    });

    assert.equal(rowOffered.status, "Sudah ditawarkan");
    assert.deepEqual(resolveLinkedQuotationLink(rowOffered), {
      href: "/penawaran/lihat/99999999-8888-4777-8666-555555555555",
      label: "PNW-202611-0009",
    });
  });

  it("tidak menghasilkan PNW-<uuid> mentah bila UUID belum memiliki relasi penawaran", () => {
    const link = resolveLinkedQuotationLink({
      id: "11111111-2222-4333-8444-555555555555",
    });
    assert.equal(link, null);

    const legacyLink = resolveLinkedQuotationLink({ id: "PMT-0005" });
    assert.deepEqual(legacyLink, {
      href: "/penawaran/lihat/PNW-0005",
      label: "PNW-0005",
    });
  });

  it("menggabungkan data DB dan lokal tanpa duplikasi ID", () => {
    const dbItem = mapDbServiceRequestToPermintaan({
      id: "11111111-2222-4333-8444-555555555555",
      partner_id: SEEDED_PARTNER_JASA_ID,
      customer_name: "PT Satu",
      customer_email: "satu@example.com",
      customer_phone: "081200001111",
      title: "Jasa A",
      status: "baru",
      created_at: "2026-11-22T08:00:00.000Z",
    });
    const merged = mergeServiceRequestsWithLocal([dbItem], [dbItem]);
    assert.equal(merged.length, 1);
  });

  it("hanya menerapkan status Sudah ditawarkan bila ada penawaran lokal aktif yang cocok (tidak tertimpa cache lama)", () => {
    const dbItem = mapDbServiceRequestToPermintaan({
      id: "11111111-2222-4333-8444-555555555555",
      partner_id: SEEDED_PARTNER_JASA_ID,
      customer_name: "PT Satu",
      customer_email: "satu@example.com",
      customer_phone: "081200001111",
      title: "Jasa A",
      status: "baru",
      created_at: "2026-11-22T08:00:00.000Z",
    });

    // Tanpa penawaran lokal aktif, status tetap mengikuti DB ("Baru")
    const withoutQuo = applyLocalQuotationOverlayToRequests([dbItem], []);
    assert.equal(withoutQuo.length, 1);
    assert.equal(withoutQuo[0].status, "Baru");

    // Dengan penawaran lokal aktif untuk permintaan ini, status & tautan penawaran terpasang 1:1
    const withQuo = applyLocalQuotationOverlayToRequests([dbItem], [
      {
        id: "QUO-123",
        quotation_number: "PNW-0006",
        permintaan_id: dbItem.id,
      },
    ]);
    assert.equal(withQuo.length, 1);
    assert.equal(withQuo[0].status, "Sudah ditawarkan");
    assert.equal(withQuo[0].quotationId, "QUO-123");
    assert.equal(withQuo[0].quotationNumber, "PNW-0006");
  });

  it("membedakan hasil API kosong [] (ok: true) dengan error HTTP/jaringan (ok: false)", async () => {
    const emptyFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const emptyRes = await fetchServiceRequestsFromApi(emptyFetch);
    assert.deepEqual(emptyRes, { ok: true, items: [] });

    const errorFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Token diperlukan." } }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    const errRes = await fetchServiceRequestsFromApi(errorFetch);
    assert.equal(errRes.ok, false);
    if (!errRes.ok) {
      assert.equal(errRes.status, 401);
      assert.equal(errRes.message, "Token diperlukan.");
    }

    const netErrFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };
    const netRes = await fetchServiceRequestsFromApi(netErrFetch);
    assert.equal(netRes.ok, false);
    if (!netRes.ok) {
      assert.equal(netRes.status, 0);
    }
  });

  it("tidak menyisipkan mock token di production bila tidak ada token login tersimpan", () => {
    assert.equal(
      resolveBearerHeader("mock-partner-token", { allowMockFallback: false, storedToken: null }),
      undefined
    );
    assert.equal(
      resolveBearerHeader("mock-partner-token", { allowMockFallback: false, storedToken: "real-jwt-123" }),
      "Bearer real-jwt-123"
    );
    assert.equal(
      resolveBearerHeader("mock-partner-token", { allowMockFallback: true, storedToken: null }),
      "Bearer mock-partner-token"
    );
  });
});

describe("PRO-310: Integrasi Simulator M5 -> POST & GET /api/m4/v1/service-requests (M4-US3-AC3)", () => {
  it("menyimpan permintaan dari payload M5 ke DB lokal lalu memetakannya ke UI detail", async () => {
    const uniqueEmail = `pro310.sim.${Date.now()}@example.com`;
    let createdId: string | null = null;
    let createdCustomerId: string | null = null;

    try {
      const postRes = await createServiceRequestRoute(
        new Request("http://localhost:3000/api/m4/v1/service-requests", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Service-Key": process.env.SERVICE_KEY || "araya-m4-service-key-2026",
          },
          body: JSON.stringify({
            partner_id: SEEDED_PARTNER_JASA_ID,
            customer_name: "Simulasi M5 PRO-310",
            customer_email: uniqueEmail,
            customer_phone: "081799990001",
            title: "Uji Kirim Permintaan M5 ke M4",
            description: "Simulasi integrasi PRO-310.",
          }),
        })
      );

      assert.equal(postRes.status, 201);
      const postJson = await postRes.json();
      assert.equal(postJson.success, true);
      createdId = postJson.data.id;
      createdCustomerId = postJson.data.customer_id;

      const getRes = await getServiceRequestByIdRoute(
        new Request(`http://localhost:3000/api/m4/v1/service-requests/${createdId}`, {
          headers: { Authorization: "Bearer mock-partner-token" },
        }),
        { params: Promise.resolve({ id: createdId! }) }
      );
      assert.equal(getRes.status, 200);
      const getJson = await getRes.json();
      const mapped = mapDbServiceRequestToPermintaan(getJson.data);
      assert.match(mapped.displayCode || "", /^PMT-\d{6}-\d{4}$/);
      assert.equal(mapped.status, "Baru");
      assert.equal(mapped.title, "Uji Kirim Permintaan M5 ke M4");
      assert.equal(buildCreateQuotationHref(mapped), `/penawaran/tambah?request_id=${createdId}`);
    } finally {
      if (createdId) {
        await prisma.service_requests.deleteMany({ where: { id: createdId } });
      }
      if (createdCustomerId) {
        await prisma.customers.deleteMany({ where: { id: createdCustomerId, email: uniqueEmail } });
      }
    }
  });

  it("resolvePermintaanProgress memetakan progres 4 tahap (Baru -> Draf -> Terkirim -> Disetujui -> Invoice) secara dinamis dari DB", () => {
    const baseRow = {
      id: "33333333-3333-4333-8333-333333333333",
      partner_id: SEEDED_PARTNER_JASA_ID,
      customer_name: "PT Uji Dinamis",
      customer_phone: "081200001111",
      title: "Audit Sistem",
      status: "baru",
      created_at: "2026-12-01T08:00:00.000Z",
    };

    const sBaru = resolvePermintaanProgress(mapDbServiceRequestToPermintaan(baseRow));
    assert.deepEqual(sBaru, { isOffered: false, isSent: false, isApproved: false, hasInvoice: false, isInvoicePaid: false });

    const sDraft = resolvePermintaanProgress(
      mapDbServiceRequestToPermintaan({
        ...baseRow,
        status: "sudah_ditawarkan",
        quotations: { id: "q1", quotation_number: "PNW-202612-0001", status: "draf", created_at: "2026-12-01T09:00:00.000Z" },
      })
    );
    assert.deepEqual(sDraft, { isOffered: true, isSent: false, isApproved: false, hasInvoice: false, isInvoicePaid: false });

    const sSent = resolvePermintaanProgress(
      mapDbServiceRequestToPermintaan({
        ...baseRow,
        status: "sudah_ditawarkan",
        quotations: { id: "q1", quotation_number: "PNW-202612-0001", status: "terkirim", sent_at: "2026-12-01T10:00:00.000Z" },
      })
    );
    assert.deepEqual(sSent, { isOffered: true, isSent: true, isApproved: false, hasInvoice: false, isInvoicePaid: false });

    const sInv = resolvePermintaanProgress(
      mapDbServiceRequestToPermintaan({
        ...baseRow,
        status: "sudah_ditawarkan",
        quotations: {
          id: "q1",
          quotation_number: "PNW-202612-0001",
          status: "disetujui",
          approved_at: "2026-12-02T10:00:00.000Z",
          invoices: { id: "inv1", invoice_number: "INV-202612-0001", status: "PAID", created_at: "2026-12-02T11:00:00.000Z" },
        },
      })
    );
    assert.deepEqual(sInv, { isOffered: true, isSent: true, isApproved: true, hasInvoice: true, isInvoicePaid: true });

    // Waktu harus selalu dalam zona Asia/Jakarta (UTC+7 WIB), tidak bergantung TZ lokal mesin
    const wibSample = mapDbServiceRequestToPermintaan({
      ...baseRow,
      created_at: "2026-12-02T17:29:11.080Z",
    });
    assert.equal(wibSample.date, "3 Des 2026");
    assert.equal(wibSample.time, "00.29 WIB");
  });
});
