import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCustomerApprovalWhatsAppUrl,
  createQuotationViaApi,
  fetchPartnerQuotationDetailApi,
  fetchPartnerQuotationsApi,
  filterActivePartnerServices,
  formatRequestDisplayCode,
  mapServiceRequestRowToPrefill,
  normalizeWhatsAppTo62,
  resolveQuotationAuthHeader,
  sendQuotationViaWhatsAppApi,
} from "@/lib/data/quotation-workflow-api";
import { mapDatabaseRowToQuotation } from "@/lib/data/mock-quotations";
import { ProductItem } from "@/types/product";
import { Quotation } from "@/types/quotation";

const SAMPLE_REQUEST_UUID = "30000000-0000-0000-0000-000000000001";
const SAMPLE_CUSTOMER_UUID = "9008e27e-e6fb-406c-bacb-91f6a9176f02";
const SAMPLE_SERVICE_UUID = "40000000-0000-0000-0000-000000000001";
const SAMPLE_QUOTATION_UUID = "50000000-0000-0000-0000-000000000001";

describe("PRO-311: Prefill service_request, Jasa-only lock & WhatsApp helper (M4-US2-AC4 & AC5)", () => {
  it("mengunci pilihan item khusus kategori Jasa berstatus Aktif milik Partner", () => {
    const catalog: ProductItem[] = [
      { id: "1", sku: "SRV-1", name: "Jasa Audit", category: "Jasa", price: "1000000.00", description: "Audit sistem", status: "Aktif" },
      { id: "2", sku: "SRV-2", name: "Jasa Nonaktif", category: "Jasa", price: "500000.00", description: "Layanan lama", status: "Nonaktif" },
      { id: "3", sku: "PRD-1", name: "Laptop Kantor", category: "Produk", price: "9000000.00", description: "Perangkat kantor", status: "Aktif" },
    ];
    const filtered = filterActivePartnerServices(catalog);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, "1");
    assert.equal(filtered[0].category, "Jasa");
    assert.equal(filtered[0].status, "Aktif");
  });

  it("memetakan respons API service_request menjadi prefill form penawaran", () => {
    const prefill = mapServiceRequestRowToPrefill({
      id: SAMPLE_REQUEST_UUID,
      customer_id: SAMPLE_CUSTOMER_UUID,
      customer_name: "Dudi Santoso",
      customer_email: "dudi@example.com",
      customer_phone: "081711223344",
      title: "Konsultasi Transformasi Digital",
      description: "Pendampingan sistem keuangan UMKM.",
      status: "baru",
      created_at: "2026-11-23T04:00:00.000Z",
    });

    assert.equal(prefill.id, SAMPLE_REQUEST_UUID);
    assert.equal(prefill.customerId, SAMPLE_CUSTOMER_UUID);
    assert.equal(prefill.customerName, "Dudi Santoso");
    assert.equal(prefill.whatsapp, "+62 817 1122 3344");
    assert.equal(prefill.status, "Baru");
    assert.equal(formatRequestDisplayCode(prefill.id), "SR-30000000");
  });

  it("menormalisasi nomor WA (08..., 8..., +62...) dan menyusun URL wa.me/62...", () => {
    assert.equal(normalizeWhatsAppTo62("0812-3456-7890"), "6281234567890");
    assert.equal(normalizeWhatsAppTo62("812-3456-7890"), "6281234567890");
    assert.equal(normalizeWhatsAppTo62("+62 817 1122 3344"), "6281711223344");

    const url = buildCustomerApprovalWhatsAppUrl({
      phone: "0812-3456-7890",
      customerName: "PT Maju Bersama",
      senderName: "Rani K.",
      quotationId: SAMPLE_QUOTATION_UUID,
      quotationNumber: "PNW-202611-0001",
      title: "Audit Pajak",
      totalAmount: 3500000,
      validUntil: "2026-12-07",
      origin: "https://araya.local",
    });
    assert.ok(url?.startsWith("https://wa.me/6281234567890?text="));
    assert.ok(url?.includes("PNW-202611-0001"));

    const invalid = buildCustomerApprovalWhatsAppUrl({
      phone: "123",
      customerName: "Invalid",
      senderName: "Rani K.",
      quotationId: SAMPLE_QUOTATION_UUID,
      quotationNumber: "PNW-0001",
      title: "Test",
      totalAmount: 100000,
    });
    assert.equal(invalid, null);
  });
});

describe("PRO-311 / v4.2: Alur API Partner Jasa UC-04 (POST /quotations tanpa PPN & POST /send-whatsapp)", () => {
  it("POST /api/m4/v1/quotations mengirim service_request_id, status draf, dan tax_rate 0 sesuai v4.2", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ url, body });

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: SAMPLE_QUOTATION_UUID,
            quotation_number: "PNW-202611-0010",
            customer_id: SAMPLE_CUSTOMER_UUID,
            service_request_id: SAMPLE_REQUEST_UUID,
            quotation_date: "2026-11-23",
            valid_until: "2026-12-07",
            status: "draf",
            subtotal: "1000000.00",
            discount_amount: "0.00",
            tax_amount: "0.00",
            total_amount: "1000000.00",
            customers: { name: "Dudi Santoso", phone: "081711223344", email: "dudi@example.com" },
            quotation_items: [],
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };

    const prefill = mapServiceRequestRowToPrefill({
      id: SAMPLE_REQUEST_UUID,
      customer_id: SAMPLE_CUSTOMER_UUID,
      customer_name: "Dudi Santoso",
      customer_phone: "081711223344",
      title: "Konsultasi",
      status: "baru",
    });

    const result = await createQuotationViaApi(
      {
        permintaan: prefill,
        customerId: SAMPLE_CUSTOMER_UUID,
        customerName: "Dudi Santoso",
        customerPhone: "081711223344",
        quotationNumber: "PNW-0010",
        quotationDate: "2026-11-23",
        validUntil: "2026-12-07",
        notes: "Catatan",
        items: [
          {
            product_service_id: SAMPLE_SERVICE_UUID,
            name: "Jasa Audit",
            quantity: 1,
            unit_price: 1000000,
            subtotal: 1000000,
            category: "Jasa",
          },
        ],
        subtotal: 1000000,
        taxRate: 0,
        taxAmount: 0,
        totalAmount: 1000000,
      },
      mockFetch
    );

    assert.equal(result.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.service_request_id, SAMPLE_REQUEST_UUID);
    assert.equal(calls[0].body.status, "draf");
    const sentItems = calls[0].body.items as Array<{ tax_rate: number }>;
    assert.equal(sentItems[0].tax_rate, 0);
    if (result.ok) {
      assert.equal(result.data.id, SAMPLE_QUOTATION_UUID);
      assert.equal(result.data.tax_amount, 0);
      assert.equal(result.data.total_amount, 1000000);
    }
  });

  it("POST /send memanggil endpoint baku PRD §6.2 tanpa fallback PATCH /status dan tanpa eskalasi mock-admin-token", async () => {
    const sampleQuo: Quotation = {
      id: SAMPLE_QUOTATION_UUID,
      quotation_number: "PNW-202611-0010",
      customer_id: SAMPLE_CUSTOMER_UUID,
      customer_name: "Dudi Santoso",
      customer_phone: "081711223344",
      quotation_date: "2026-11-23",
      valid_until: "2026-12-07",
      status: "draf",
      subtotal: 1000000,
      discount_amount: 0,
      tax_amount: 110000,
      total_amount: 1110000,
      items: [],
    };

    const mockWaFetch: typeof fetch = async (input) => {
      assert.ok(String(input).endsWith(`/api/m4/v1/quotations/${SAMPLE_QUOTATION_UUID}/send-whatsapp`));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            whatsapp_url: "https://wa.me/6281711223344?text=Halo",
            quotation: {
              id: SAMPLE_QUOTATION_UUID,
              quotation_number: "PNW-202611-0010",
              customer_id: SAMPLE_CUSTOMER_UUID,
              status: "terkirim",
              subtotal: "1000000.00",
              tax_amount: "110000.00",
              total_amount: "1110000.00",
              sent_at: "2026-11-23T05:00:00.000Z",
              customers: { name: "Dudi Santoso", phone: "081711223344" },
              quotation_items: [],
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const waResult = await sendQuotationViaWhatsAppApi(sampleQuo, "Rani K.", mockWaFetch);
    assert.equal(waResult.ok, true);
    if (waResult.ok) {
      assert.equal(waResult.data.status, "terkirim");
      assert.equal(waResult.whatsappUrl, "https://wa.me/6281711223344?text=Halo");
    }

    let waErrorCalls = 0;
    const missingWaFetch: typeof fetch = async () => {
      waErrorCalls += 1;
      return new Response(
        JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: "Penawaran tidak ditemukan." } }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    };
    const errRes = await sendQuotationViaWhatsAppApi(sampleQuo, "Rani K.", missingWaFetch);
    assert.equal(waErrorCalls, 1);
    assert.equal(errRes.ok, false);

    let listCalls = 0;
    const listForbiddenFetch: typeof fetch = async () => {
      listCalls += 1;
      return new Response(JSON.stringify({ success: false }), { status: 403 });
    };
    assert.deepEqual(await fetchPartnerQuotationsApi(listForbiddenFetch), []);
    assert.equal(listCalls, 1);

    let detailCalls = 0;
    const detailForbiddenFetch: typeof fetch = async () => {
      detailCalls += 1;
      return new Response(JSON.stringify({ success: false }), { status: 403 });
    };
    assert.equal(await fetchPartnerQuotationDetailApi(SAMPLE_QUOTATION_UUID, detailForbiddenFetch), null);
    assert.equal(detailCalls, 1);

    assert.equal(resolveQuotationAuthHeader({ allowMockFallback: false, storedToken: null }), undefined);
    assert.equal(resolveQuotationAuthHeader({ allowMockFallback: false, storedToken: "jwt-123" }), "Bearer jwt-123");
  });

  it("mapDatabaseRowToQuotation menangani objek Date Prisma, menjaga nama jasa katalog, dan tidak mencampur notes ke permintaan_title", () => {
    const mapped = mapDatabaseRowToQuotation({
      id: SAMPLE_QUOTATION_UUID,
      quotation_number: "PNW-202612-0099",
      customer_id: SAMPLE_CUSTOMER_UUID,
      quotation_date: new Date("2026-12-03T00:00:00.000Z"),
      valid_until: new Date("2027-01-02T00:00:00.000Z"),
      status: "draf",
      subtotal: "12500000.00",
      discount_amount: "0.00",
      tax_amount: "0.00",
      total_amount: "12500000.00",
      notes: "Catatan khusus customer",
      customers: { name: "PT Pasundan Digital Niaga", phone: "+62 821 1234 5678" },
      quotation_items: [
        {
          id: "qi-1",
          product_service_id: SAMPLE_SERVICE_UUID,
          description: "Ruang lingkup audit server",
          quantity: "1",
          unit_price: "12500000.00",
          subtotal: "12500000.00",
          products_services: { name: "Jasa Audit Keamanan", type: "SERVICE", unit: "Proyek" },
        },
      ],
    });

    assert.equal(mapped.quotation_date, "2026-12-03");
    assert.equal(mapped.valid_until, "2027-01-02");
    assert.equal(mapped.permintaan_title, undefined);
    assert.equal(mapped.items[0].name, "Jasa Audit Keamanan");
    assert.equal(mapped.items[0].description, "Ruang lingkup audit server");
  });
});
