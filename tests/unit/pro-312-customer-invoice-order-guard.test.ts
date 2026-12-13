import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInvoiceWhatsAppMessage,
  buildInvoiceWhatsAppUrl,
  buildM5TrackUrl,
  computeDefaultInvoiceDueDate,
  evaluateOrderProcessGuard,
  FALLBACK_TRACK_INSTRUCTION,
  formatDueTermLabel,
  getEntityInitials,
  getInvoiceStatusLabel,
  getOrderStatusLabel,
  isInvoiceOverdue,
  normalizeInvoiceStatus,
  normalizeOrderStatus,
  resolveTrackingCode,
} from "@/lib/invoice-order-helpers";
import {
  mapApiInvoiceRowToRecord,
  mapApiOrderRowToRecord,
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
    assert.equal(guardBaru.blockedByUnpaidInvoice, false);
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

describe("Invoice & Order v4.2: PATCH Order Status, Jatuh Tempo 7 Hari & Pesan WA M5_TRACK_URL", () => {
  it("updatePartnerOrderStatusApi menegakkan urutan BR-09 dan menolak mutasi mock palsu di production (!isDev)", async () => {
    let fetchCalled = false;
    const spyFetch: typeof fetch = async (input, init) => {
      fetchCalled = true;
      assert.ok(String(input).endsWith(`/api/m4/v1/orders/${initialOrders[0].id}/status`));
      assert.equal(init?.method, "PATCH");
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    };

    // Order Selesai -> BR-09 menolak SEBELUM memanggil API
    const blockedFinal = await updatePartnerOrderStatusApi(
      initialOrders[2],
      "diproses",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(blockedFinal.ok, false);
    assert.equal(fetchCalled, false);

    // Order Baru -> lompat langsung ke Selesai ditolak BR-09
    const blockedSkip = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "selesai",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(blockedSkip.ok, false);
    assert.equal(fetchCalled, false);

    // Order Baru -> Diproses memanggil PATCH /api/m4/v1/orders/[id]/status
    const allowed = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "diproses",
      "Feby Putri",
      spyFetch,
      { allowDevFallback: false }
    );
    assert.equal(allowed.ok, true);
    assert.equal(fetchCalled, true);

    // Production (!isDev) saat 404 atau network error wajib mengembalikan error jujur
    const notFoundFetch: typeof fetch = async () => new Response("Not Found", { status: 404 });
    const prodNotFound = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "diproses",
      "Feby Putri",
      notFoundFetch,
      { allowDevFallback: false }
    );
    assert.equal(prodNotFound.ok, false);

    const netErrFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };
    const prodNetErr = await updatePartnerOrderStatusApi(
      initialOrders[0],
      "diproses",
      "Feby Putri",
      netErrFetch,
      { allowDevFallback: false }
    );
    assert.equal(prodNetErr.ok, false);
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
    assert.equal(resolveTrackingCode("48293615", "INV-1"), "48293615");
    const fallback1 = resolveTrackingCode(undefined, "INV-202611-0099");
    const fallback2 = resolveTrackingCode("", "INV-202611-0099");
    assert.match(fallback1, /^\d{8}$/);
    assert.equal(fallback1, fallback2);
    assert.equal(getEntityInitials("PT Maju Bersama"), "MB");

    const sampleInvoice = {
      invoice_number: "INV-202611-0001",
      customer_name: "Rina",
      partner_name: "Araya Konsultan",
      total_amount: 6500000,
      tracking_code: "48293615",
      customer_phone: "081234567890",
    };

    // Tanpa M5_TRACK_URL -> teks petunjuk fallback
    assert.equal(buildM5TrackUrl("48293615", ""), null);
    const msgFallback = buildInvoiceWhatsAppMessage(sampleInvoice, "");
    assert.ok(msgFallback.includes("Halo Rina, berikut invoice dari Araya Konsultan:"));
    assert.ok(msgFallback.includes("No. Invoice : INV-202611-0001"));
    assert.ok(msgFallback.includes("Kode Lacak  : 48293615"));
    assert.ok(msgFallback.includes(FALLBACK_TRACK_INSTRUCTION));

    // Dengan M5_TRACK_URL -> URL ?kode=48293615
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

  it("mapper defensif Invoice & Order mengubah Prisma Decimal string dan default jatuh tempo +7 hari", () => {
    const mappedInv = mapApiInvoiceRowToRecord({
      id: "inv-uuid-1",
      invoice_number: "INV-202611-0099",
      tracking_code: "48293615",
      status: "belum_lunas",
      invoice_date: "2026-11-20",
      subtotal: "6500000.00",
      tax_amount: "0.00",
      total_amount: "6500000.00",
      customers: { id: "cust-1", name: "PT Maju Bersama", email: "budi@maju.co.id" },
      partners: { id: "partner-1", name: "Araya Konsultan" },
      invoice_items: [
        { id: "li-1", description: "Audit Keuangan — Q4", quantity: "2", unit_price: "3250000.00", subtotal: "6500000.00" },
      ],
    });
    assert.equal(mappedInv.subtotal, 6500000);
    assert.equal(mappedInv.tax_amount, 0);
    assert.equal(mappedInv.total_amount, 6500000);
    assert.equal(mappedInv.due_date, "2026-11-27");
    assert.equal(mappedInv.tracking_code, "48293615");
    assert.equal(mappedInv.items[0].name, "Audit Keuangan");
    assert.equal(Number.isNaN(mappedInv.total_amount), false);

    const mappedOrd = mapApiOrderRowToRecord({
      id: "ord-uuid-1",
      order_number: "ORD-202611-0099",
      status: "diproses",
      total_amount: "6500000.00",
      customers: { id: "cust-1", name: "PT Maju Bersama" },
      invoices: { id: "inv-uuid-1", invoice_number: "INV-202611-0099", status: "lunas", tracking_code: "48293615" },
      order_items: [{ id: "oi-1", name: "Audit Keuangan", quantity: "2", unit_price: "3250000.00", subtotal: "6500000.00" }],
    });
    assert.equal(mappedOrd.status, "diproses");
    assert.equal(mappedOrd.invoice_status, "lunas");
    assert.equal(mappedOrd.tracking_code, "48293615");
    assert.equal(mappedOrd.total_amount, 6500000);
    assert.ok(mappedOrd.timeline.length >= 1);
  });
});
