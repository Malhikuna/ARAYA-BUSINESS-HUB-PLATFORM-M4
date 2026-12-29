import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_QUOTATION_ITEM_QUANTITY,
  parseQuotationQuantityInput,
  validateQuotationForm,
} from "@/lib/quotation-form-validation";
import { quotationItemSchema } from "@/lib/services/quotation.schema";
import {
  derivePermintaanIdFromQuotationNumber,
  calculateValidUntil,
  formatTanggalIndo,
  getTodayDateStr,
  hitungMasaBerlaku,
  normalizeQuotationStatus,
  getQuotationStatusLabel,
  parsePriceRupiah,
} from "@/lib/quotation-helpers";
import { generateQuotationNumberForPermintaan } from "@/lib/data/mock-quotations";
import { initialPermintaan } from "@/lib/data/mock-permintaan-data";
import { ProductItem } from "@/types/product";

const activePermintaan = initialPermintaan.find((p) => p.status === "Baru")!;
const offeredPermintaan = initialPermintaan.find((p) => p.status === "Sudah ditawarkan")!;

const sampleCatalog: ProductItem[] = [
  { id: "ITEM-002", sku: "SRV-WEB-002", name: "Jasa Pembuatan Website Korporat", category: "Jasa", unit: "Paket", price: "3200000", status: "Aktif", description: "Pembuatan website korporat" },
  { id: "ITEM-004", sku: "SRV-DSN-004", name: "Jasa Desain Logo", category: "Jasa", unit: "Paket", price: "750000", status: "Aktif", description: "Desain logo brand" },
  { id: "ITEM-005", sku: "SRV-BIZ-005", name: "Paket Konsultasi Bisnis", category: "Jasa", unit: "Sesi", price: "1500000", status: "Nonaktif", description: "Konsultasi bisnis nonaktif" },
  { id: "ITEM-010", sku: "PRD-LPT-010", name: "Laptop Kantor 14 Inci", category: "Produk", unit: "Unit", stock: 12, price: "8900000", status: "Aktif", description: "Laptop operasional kantor" },
];

describe("validateQuotationForm (PRD UC-04 & BR-13)", () => {
  it("mengizinkan Partner bebas mengatur jumlah (>= 1) dan menambah beberapa jasa aktif", () => {
    const res = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      catalogProducts: sampleCatalog,
      items: [
        { product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 3, unit_price: 3200000, subtotal: 9600000, category: "Jasa" },
        { product_service_id: "ITEM-004", name: "Jasa Desain Logo", quantity: 2, unit_price: 750000, subtotal: 1500000, category: "Jasa" },
      ],
    });
    assert.equal(res.isValid, true);
    assert.equal(res.errorMessage, null);
  });

  it("menolak dengan error merah jika daftar item kosong, jasa belum dipilih, atau jumlah <= 0", () => {
    const emptyRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      items: [],
    });
    assert.equal(emptyRes.isValid, false);
    assert.equal(emptyRes.bannerType, "error");

    const unselectedRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      items: [{ product_service_id: "", name: "", quantity: 1, unit_price: 0, subtotal: 0, category: "Jasa" }],
    });
    assert.equal(unselectedRes.isValid, false);
    assert.equal(unselectedRes.bannerType, "error");

    const zeroQtyRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 0, unit_price: 3200000, subtotal: 0, category: "Jasa" }],
    });
    assert.equal(zeroQtyRes.isValid, false);
    assert.equal(zeroQtyRes.bannerType, "error");

    const invalidDatesRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      quotationDate: "2026-12-10",
      validUntil: "2026-12-05",
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 1, unit_price: 3200000, subtotal: 3200000, category: "Jasa" }],
    });
    assert.equal(invalidDatesRes.isValid, false);

    const zeroPriceRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      quotationDate: "2026-12-10",
      validUntil: "2026-12-24",
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 1, unit_price: 0, subtotal: 0, category: "Jasa" }],
    });
    assert.equal(zeroPriceRes.isValid, false);
  });

  it("menolak item Produk fisik dan Jasa Nonaktif sesuai BR-13 & UC-04", () => {
    const productRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      catalogProducts: sampleCatalog,
      items: [{ product_service_id: "ITEM-010", name: "Laptop Kantor 14 Inci", quantity: 1, unit_price: 8900000, subtotal: 8900000, category: "Produk" }],
    });
    assert.equal(productRes.isValid, false);
    assert.equal(productRes.bannerType, "error");

    const inactiveServiceRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      catalogProducts: sampleCatalog,
      items: [{ product_service_id: "ITEM-005", name: "Paket Konsultasi Bisnis", quantity: 1, unit_price: 1500000, subtotal: 1500000, category: "Jasa" }],
    });
    assert.equal(inactiveServiceRes.isValid, false);
    assert.equal(inactiveServiceRes.bannerType, "error");
  });

  it("menolak pembuatan penawaran ganda untuk permintaan yang sudah ditawarkan (BR-13)", () => {
    const dupRes = validateQuotationForm({
      permintaanData: offeredPermintaan,
      selectedCustomerId: "CUST-001",
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 1, unit_price: 3200000, subtotal: 3200000, category: "Jasa" }],
    });
    assert.equal(dupRes.isValid, false);
    assert.equal(dupRes.bannerType, "error");
    assert.ok(dupRes.actionHref?.startsWith("/penawaran/lihat/"));
  });

  it("mem-parsing & membatasi input jumlah penawaran ke bilangan bulat 1–9.999 (anti titik/desimal & overflow)", () => {
    assert.deepEqual(parseQuotationQuantityInput("1.0"), { value: 1, wasClamped: false, hadInvalidChar: true });
    assert.deepEqual(parseQuotationQuantityInput("1."), { value: 1, wasClamped: false, hadInvalidChar: true });
    assert.deepEqual(parseQuotationQuantityInput("2,5"), { value: 2, wasClamped: false, hadInvalidChar: true });
    assert.deepEqual(parseQuotationQuantityInput("029"), { value: 29, wasClamped: false, hadInvalidChar: false });
    assert.deepEqual(parseQuotationQuantityInput("0"), { value: 0, wasClamped: false, hadInvalidChar: false });
    assert.deepEqual(parseQuotationQuantityInput("0291029109210921092"), {
      value: MAX_QUOTATION_ITEM_QUANTITY,
      wasClamped: true,
      hadInvalidChar: false,
    });

    const decimalRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      catalogProducts: sampleCatalog,
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 1.5, unit_price: 3200000, subtotal: 4800000, category: "Jasa" }],
    });
    assert.equal(decimalRes.isValid, false);

    const overflowRes = validateQuotationForm({
      permintaanData: activePermintaan,
      selectedCustomerId: "CUST-001",
      catalogProducts: sampleCatalog,
      items: [{ product_service_id: "ITEM-002", name: "Jasa Pembuatan Website Korporat", quantity: 10000, unit_price: 3200000, subtotal: 32000000000, category: "Jasa" }],
    });
    assert.equal(overflowRes.isValid, false);

    // Schema backend juga menolak desimal & angka > 9.999
    const baseItem = { product_service_id: "550e8400-e29b-41d4-a716-446655440000", unit_price: 750000 };
    assert.equal(quotationItemSchema.safeParse({ ...baseItem, quantity: 1 }).success, true);
    assert.equal(quotationItemSchema.safeParse({ ...baseItem, quantity: 9999 }).success, true);
    assert.equal(quotationItemSchema.safeParse({ ...baseItem, quantity: 1.5 }).success, false);
    assert.equal(quotationItemSchema.safeParse({ ...baseItem, quantity: 10000 }).success, false);
  });
});

describe("quotation-helpers (regex PNW-, tanggal, status, harga, nomor aman)", () => {
  it("menurunkan PMT-XXXX dengan benar untuk format backend PNW-YYYYMM-XXXX dan ringkas PNW-XXXX", () => {
    assert.equal(derivePermintaanIdFromQuotationNumber("PNW-202611-0001"), "PMT-0001");
    assert.equal(derivePermintaanIdFromQuotationNumber("PNW-202611-42"), "PMT-0042");
    assert.equal(derivePermintaanIdFromQuotationNumber("PNW-0007"), "PMT-0007");
    assert.equal(derivePermintaanIdFromQuotationNumber("INVALID-123"), undefined);
    assert.equal(derivePermintaanIdFromQuotationNumber(""), undefined);
  });

  it("menangani tanggal tidak valid di calculateValidUntil tanpa menghasilkan NaN", () => {
    assert.equal(calculateValidUntil("2026-11-10", 14), "2026-11-24");
    assert.equal(calculateValidUntil(""), "");
    assert.equal(calculateValidUntil("bukan-tanggal"), "");
    assert.equal(calculateValidUntil("2026-99-99"), "");
    assert.equal(calculateValidUntil("2026-11-10", Number.NaN), "");
  });

  it("menormalkan 3 status resmi v4.2 (Draf, Terkirim, Disetujui) dan memetakan status legacy ke Terkirim", () => {
    assert.equal(normalizeQuotationStatus("draf"), "DRAFT");
    assert.equal(normalizeQuotationStatus("terkirim"), "SENT");
    assert.equal(normalizeQuotationStatus("disetujui"), "APPROVED");
    assert.equal(normalizeQuotationStatus("PENDING_APPROVAL"), "SENT");
    assert.equal(getQuotationStatusLabel("PENDING_APPROVAL"), "Terkirim");
    assert.equal(getQuotationStatusLabel("draf"), "Draf");
    assert.equal(getQuotationStatusLabel("disetujui"), "Disetujui");
  });

  it("mem-parsing nominal harga secara deterministik (Round-Half-Up) dan fallback 0 untuk input tidak valid", () => {
    assert.equal(parsePriceRupiah("2500000.00"), 2500000);
    assert.equal(parsePriceRupiah("1500.50"), 1501);
    assert.equal(parsePriceRupiah("1500.49"), 1500);
    assert.equal(parsePriceRupiah("tidak-valid"), 0);
    assert.equal(parsePriceRupiah(undefined), 0);
  });

  it("menghasilkan nomor PNW- aman untuk ID permintaan UUID tanpa mengembalikan raw UUID", () => {
    assert.equal(generateQuotationNumberForPermintaan("PMT-0007"), "PNW-0007");
    const fromUuid = generateQuotationNumberForPermintaan("550e8400-e29b-41d4-a716-446655440000");
    assert.match(fromUuid, /^PNW-\d{4}$/);
  });

  it("formatTanggalIndo, getTodayDateStr WIB, dan hitungMasaBerlaku saat valid_until kosong", () => {
    assert.equal(formatTanggalIndo("2026-12-28"), "28 Des 2026");
    assert.equal(formatTanggalIndo("2026-12-28T18:30:00.000Z"), "29 Des 2026");
    assert.match(getTodayDateStr(), /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(hitungMasaBerlaku("2026-12-28", undefined), {
      durasiHari: 0,
      labelMasaBerlaku: "-",
      sisaHariLabel: "-",
    });
    assert.deepEqual(hitungMasaBerlaku("2026-12-28", ""), {
      durasiHari: 0,
      labelMasaBerlaku: "-",
      sisaHariLabel: "-",
    });
    assert.equal(hitungMasaBerlaku("2026-12-01", "2026-12-15").labelMasaBerlaku, "14 hari (hingga 15 Des 2026)");
  });
});
