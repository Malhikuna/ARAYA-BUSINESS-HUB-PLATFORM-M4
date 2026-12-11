import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  buildM5TrackUrl,
  computeDefaultInvoiceDueDate,
  evaluateOrderProcessGuard,
  FALLBACK_TRACK_INSTRUCTION,
  formatDateId,
  formatDateTimeWib,
  formatDueTermLabel,
  getEntityInitials,
  getInvoiceStatusLabel,
  getOrderStatusLabel,
  hasValidWhatsAppPhone,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
  normalizeOrderStatus,
  resolveTrackingCode,
  sanitizeInvoiceOrderErrorMessage,
} from "@/lib/invoice-order-helpers";
import {
  fetchPartnerInvoicesResultApi,
  mapApiInvoiceRowToRecord,
  mapApiOrderRowToRecord,
  sendInvoiceViaWhatsAppResultApi,
  updatePartnerOrderStatusApi,
} from "@/lib/data/invoice-order-api";
import { initialInvoices, initialOrders } from "@/lib/data/mock-invoices-orders";

describe("Invoice & Order v4.2: Siklus BR-09, Semua Order Lunas & Status Label", () => {
  it("semua order pada daftar order sudah berstatus invoice Lunas (BR-08, U-01)", () => {
    assert.ok(initialOrders.length >= 3);
    for (const order of initialOrders) {
      assert.equal(normalizeInvoiceStatus(order.invoice_status), "PAID");
    }
  });

  it("BR-09 mengizinkan transisi Baru -> Diproses -> Selesai dan mengunci Selesai (final)", () => {
    const baruOrder = initialOrders[0];
    const guardBaru = evaluateOrderProcessGuard(baruOrder);
    assert.equal(guardBaru.canProcess, true);
    assert.equal(guardBaru.canComplete, false);
    assert.equal(guardBaru.isFinal, false);

    const diprosesOrder = initialOrders[1];
    const guardDiproses = evaluateOrderProcessGuard(diprosesOrder);
    assert.equal(guardDiproses.canProcess, false);
    assert.equal(guardDiproses.canComplete, true);
    assert.equal(guardDiproses.isFinal, false);

    const selesaiOrder = initialOrders[2];
    const guardSelesai = evaluateOrderProcessGuard(selesaiOrder);
    assert.equal(guardSelesai.isFinal, true);
    assert.equal(guardSelesai.canProcess, false);
    assert.equal(guardSelesai.canComplete, false);
    assert.ok(guardSelesai.reason?.toLowerCase().includes("selesai"));
    assert.equal(guardSelesai.reason?.includes("BR-"), false);
  });

  it("menormalisasi label status Invoice & Order secara konsisten", () => {
    assert.equal(getInvoiceStatusLabel("belum_lunas"), "Belum lunas");
    assert.equal(getInvoiceStatusLabel("PAID"), "Lunas");
    assert.equal(getOrderStatusLabel(normalizeOrderStatus("diproses")), "Diproses");
  });
});

describe("Invoice & Order v4.2: WIB Format, Tracking, WA, Diskon & Sanitasi Error", () => {
  it("formatDateTimeWib & formatDateId mengunci zona waktu Asia/Jakarta dan format titik PRD 7.1", () => {
    assert.equal(formatDateId("2026-11-20"), "20 Nov 2026");
    // 2026-11-07T10:01:00.000Z == 17.01 WIB (UTC+7)
    assert.equal(formatDateTimeWib("2026-11-07T10:01:00.000Z"), "7 Nov 2026, 17.01 WIB");
  });

  it("resolveTrackingCode hanya menerima 8 digit valid (tidak mengarang hash palsu) dan membersihkan jargon error", () => {
    assert.equal(resolveTrackingCode("48293615"), "48293615");
    assert.equal(resolveTrackingCode(undefined), "");
    assert.equal(resolveTrackingCode(""), "");
    assert.equal(resolveTrackingCode("1234"), "");
    assert.equal(buildM5TrackUrl("", "https://m5.araya.id/lacak"), null);

    assert.equal(
      sanitizeInvoiceOrderErrorMessage(
        "Order sudah selesai dan tidak dapat diubah lagi (BR-09).",
        "Gagal"
      ),
      "Order sudah selesai dan tidak dapat diubah lagi."
    );
    assert.equal(hasValidWhatsAppPhone("+6281234567890"), true);
    assert.equal(hasValidWhatsAppPhone(""), false);
  });

  it("updatePartnerOrderStatusApi menegakkan urutan BR-09 dan sanitasi pesan error BE", async () => {
    let fetchCalled = false;
    const spyFetch: typeof fetch = async (input, init) => {
      fetchCalled = true;
      assert.ok(String(input).endsWith(`/api/m4/v1/orders/${initialOrders[0].id}/status`));
      assert.equal(init?.method, "PATCH");
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    };

    const blockedFinal = await updatePartnerOrderStatusApi(
      initialOrders[2],
      "diproses",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(blockedFinal.ok, false);
    assert.equal(fetchCalled, false);

    const blockedSkip = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "selesai",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(blockedSkip.ok, false);
    assert.equal(fetchCalled, false);

    const allowed = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "diproses",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(allowed.ok, true);
    assert.equal(fetchCalled, true);

    // Pesan error BE dengan tag "(BR-09)" wajib dibersihkan sebelum masuk ke toast UI
    const jargonFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ success: false, error: { message: "Order sudah final (BR-09)." } }),
        { status: 422 }
      );
    const cleaned = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "diproses",
      "Feby Putri",
      jargonFetch,
      { allowDevFallback: false }
    );
    assert.equal(cleaned.ok, false);
    if (!cleaned.ok) {
      assert.equal(cleaned.message, "Order sudah final.");
    }
  });

  it("fetchPartnerInvoicesResultApi tidak menimpa data kosong 200 OK dengan mock & sendInvoice mendukung wa_url", async () => {
    const emptyDbFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ success: true, data: [], meta: { totalPages: 1 } }), {
        status: 200,
      });
    const listRes = await fetchPartnerInvoicesResultApi(emptyDbFetch, { allowDevFallback: true });
    assert.equal(listRes.ok, true);
    assert.deepEqual(listRes.items, []);

    const waUrlFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ success: true, data: { wa_url: "https://wa.me/6281234567890?text=Halo" } }),
        { status: 200 }
      );
    const sendRes = await sendInvoiceViaWhatsAppResultApi("inv-1", waUrlFetch, {
      allowDevFallback: false,
    });
    assert.equal(sendRes.ok, true);
    if (sendRes.ok) {
      assert.equal(sendRes.whatsappUrl, "https://wa.me/6281234567890?text=Halo");
    }
  });

  it("jatuh tempo default 7 hari dan penanda visual Lewat jatuh tempo tidak mengubah status Belum lunas", () => {
    assert.equal(computeDefaultInvoiceDueDate("2026-11-20"), "2026-11-27");
    assert.equal(formatDueTermLabel("2026-11-20", "2026-11-27"), "Tempo 7 hari");

    const overdueInv = initialInvoices.find((i) => i.invoice_number === "INV-202611-0001")!;
    const freshUnpaidInv = initialInvoices.find((i) => i.invoice_number === "INV-202612-0005")!;
    const paidInv = initialInvoices.find((i) => i.invoice_number === "INV-202611-0002")!;

    assert.equal(isInvoiceOverdue(overdueInv, "2026-12-02"), true);
    assert.equal(getInvoiceStatusLabel(overdueInv.status), "Belum lunas");
    assert.equal(isInvoiceOverdue(freshUnpaidInv, "2026-12-02"), false);
    assert.equal(isInvoiceOverdue(paidInv, "2026-12-02"), false);
  });

  it("pesan WhatsApp invoice mengikuti format Analyst dengan M5_TRACK_URL dan fallback saat kosong", () => {
    assert.equal(getEntityInitials("PT Maju Bersama"), "MB");

    const sampleInvoice = {
      invoice_number: "INV-202611-0001",
      customer_name: "Rina",
      partner_name: "Araya Konsultan",
      total_amount: 6500000,
      tracking_code: "48293615",
      customer_phone: "081234567890",
    };

    assert.equal(buildM5TrackUrl("48293615", ""), null);
    const msgFallback = buildInvoiceWhatsAppMessage(sampleInvoice, "");
    assert.ok(msgFallback.includes("Halo Rina, berikut invoice dari Araya Konsultan:"));
    assert.ok(msgFallback.includes("No. Invoice : INV-202611-0001"));
    assert.ok(msgFallback.includes("Kode Lacak  : 48293615"));
    assert.ok(msgFallback.includes(FALLBACK_TRACK_INSTRUCTION));

    assert.equal(
      buildM5TrackUrl("48293615", "https://m5.araya.id/lacak/"),
      "https://m5.araya.id/lacak?kode=48293615"
    );
    const msgWithUrl = buildInvoiceWhatsAppMessage(sampleInvoice, "https://m5.araya.id/lacak");
    assert.ok(msgWithUrl.includes("Bayar dan lacak pesanan Anda di:"));
    assert.ok(msgWithUrl.includes("https://m5.araya.id/lacak?kode=48293615"));

    const waUrl = buildInvoiceWhatsAppUrl(sampleInvoice, "https://m5.araya.id/lacak");
    assert.ok(waUrl.startsWith("https://wa.me/6281234567890?text="));
  });

  it("mapper defensif Invoice & Order mempertahankan desimal eksak + discount_amount tanpa float drift", () => {
    const mappedInv = mapApiInvoiceRowToRecord({
      id: "inv-uuid-1",
      invoice_number: "INV-202611-0099",
      tracking_code: "48293615",
      status: "belum_lunas",
      invoice_date: "2026-11-20",
      subtotal: "6500000.00",
      discount_amount: "500000.00",
      tax_amount: "0.00",
      total_amount: "6000000.00",
      customers: { id: "cust-1", name: "PT Maju Bersama", email: "budi@maju.co.id" },
      partners: { id: "partner-1", nama_usaha: "Studio Kreasi Mandiri" },
      invoice_items: [
        { id: "li-1", description: "Audit Keuangan — Q4", quantity: "2", unit_price: "3250000.00", subtotal: "6500000.00" },
      ],
    });
    assert.equal(mappedInv.subtotal, 6500000);
    assert.equal(mappedInv.subtotal_decimal, "6500000.00");
    assert.equal(mappedInv.discount_amount, 500000);
    assert.equal(mappedInv.discount_decimal, "500000.00");
    assert.equal(mappedInv.total_amount, 6000000);
    assert.equal(mappedInv.total_decimal, "6000000.00");
    assert.equal(mappedInv.partner_name, "Studio Kreasi Mandiri");
    assert.equal(mappedInv.due_date, "2026-11-27");
    assert.equal(mappedInv.tracking_code, "48293615");
    assert.equal(mappedInv.items[0].name, "Audit Keuangan");
    assert.equal(mappedInv.items[0].unit, "Unit");

    const mappedOrd = mapApiOrderRowToRecord({
      id: "ord-uuid-1",
      order_number: "ORD-202611-0099",
      status: "diproses",
      subtotal: "6500000.00",
      discount_amount: "500000.00",
      total_amount: "6000000.00",
      customers: { id: "cust-1", name: "PT Maju Bersama", phone: "+6281234567890" },
      invoices: {
        id: "inv-uuid-1",
        invoice_number: "INV-202611-0099",
        status: "lunas",
        tracking_code: "48293615",
        paid_at: "2026-11-21T07:00:00.000Z",
      },
      order_items: [{ id: "oi-1", name: "Audit Keuangan", quantity: "2", unit_price: "3250000.00", subtotal: "6500000.00" }],
    });
    assert.equal(mappedOrd.status, "diproses");
    assert.equal(mappedOrd.invoice_status, "lunas");
    assert.equal(mappedOrd.invoice_paid_at, "2026-11-21T07:00:00.000Z");
    assert.equal(mappedOrd.customer_phone, "+6281234567890");
    assert.equal(mappedOrd.discount_amount, 500000);
    assert.equal(mappedOrd.total_decimal, "6000000.00");
    assert.ok(mappedOrd.timeline.length >= 1);
  });
});
