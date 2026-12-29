import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";
import {
  AUTH_SESSION_STORAGE_KEY,
  PARTNER_TIPE_USAHA_STORAGE_KEY,
  clearStoredSessionProfile,
  decodeJwtSessionPayload,
  hydrateSessionFromAuthMe,
  syncStoredSessionFromToken,
} from "@/lib/auth/session-profile-sync";
import {
  haveQuotationItemsChanged,
  MAX_QUOTATION_ITEM_DESC_LENGTH,
  MAX_QUOTATION_NOTES_LENGTH,
  validateQuotationEditForm,
  validateQuotationForm,
} from "@/lib/quotation-form-validation";
import {
  createQuotationViaApi,
  extractQuotationApiError,
  updateQuotationViaApi,
} from "@/lib/data/quotation-workflow-api";
import {
  parsePositivePriceToCents,
  validateProductForm,
} from "@/lib/product-form-validation";
import { mapApiInvoiceRowToRecord } from "@/lib/data/invoice-order-mappers";
import { fetchAllPaginatedPages } from "@/lib/pagination-helpers";
import { buildM5PartnerOptions, validateM5SimulatorForm } from "@/components/permintaan/m5-simulator-helpers";
import { partnerService } from "@/lib/services/partner-directory";
import type { PermintaanItem } from "@/types/permintaan";
import type { Quotation, QuotationFormItem, QuotationLineItem } from "@/types/quotation";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

function encodeFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

function createMemoryStorage(initial?: Record<string, string>) {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

const samplePermintaan: PermintaanItem = {
  id: UUID_1, ticketId: "SR-11111111", title: "Audit Keuangan",
  customerName: "PT Maju", customerInitials: "PM", customerAvatarBg: "bg-blue-100 text-blue-700",
  customerId: UUID_2, whatsapp: "081234567890", serviceName: "Audit", serviceCode: "",
  date: "2026-12-28", time: "10:00 WIB", status: "Baru", message: "Butuh audit",
  source: "Katalog Publik", scope: "Sesuai kebutuhan", contactPerson: "PT Maju",
  contactRole: "PIC", industry: "Keuangan", createdAt: "2026-12-28T03:00:00.000Z",
};

const baseItem: QuotationFormItem = {
  product_service_id: UUID_3,
  name: "Audit Pajak",
  description: "Laporan Q4",
  quantity: 1,
  unit_price: 5_000_000,
  subtotal: 5_000_000,
  unit: "Paket",
  category: "Jasa",
};

describe("Audit Sinkronisasi FE ↔ BE v4.2 (8 Item FE)", () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;
  const originalEnvSwitcher = process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER;

  afterEach(() => {
    const g = globalThis as { window?: unknown; localStorage?: unknown };
    if (originalWindow === undefined) delete g.window;
    else g.window = originalWindow;
    if (originalLocalStorage === undefined) delete g.localStorage;
    else g.localStorage = originalLocalStorage;
    if (originalEnvSwitcher === undefined) delete process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER;
    else process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER = originalEnvSwitcher;
  });

  it("#5 memprioritaskan role switcher di dev mode, men-decode JWT, dan membersihkan sesi basi saat logout/401", async () => {
    const dispatched: string[] = [];
    const fakeStorage = createMemoryStorage({
      auth_session: encodeFakeJwt({ role: "partner", partner_id: UUID_1, name: "Budi" }),
      araya_dev_active_role: "PARTNER_PRODUCT",
    });
    (globalThis as { window?: unknown }).window = {
      localStorage: fakeStorage,
      dispatchEvent: (ev: { type?: string }) => { dispatched.push(ev?.type || ""); return true; },
    };
    (globalThis as { localStorage?: unknown }).localStorage = fakeStorage;
    process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER = "true";

    assert.equal(resolveClientBearerHeader(), "Bearer mock-partner-product-token");

    process.env.NEXT_PUBLIC_ENABLE_ROLE_SWITCHER = "false";
    const febyJwt = encodeFakeJwt({ role: "partner", tipe_usaha: "jasa", partner_id: UUID_1, name: "Feby" });
    assert.deepEqual(decodeJwtSessionPayload(febyJwt), {
      role: "partner", tipe_usaha: "jasa", partner_id: UUID_1, name: "Feby",
    });
    assert.equal(decodeJwtSessionPayload("mock-partner-token"), null);
    assert.equal(decodeJwtSessionPayload("bukan.jwt"), null);

    const syncStore = createMemoryStorage();
    syncStoredSessionFromToken({
      token: encodeFakeJwt({ role: "partner", tipe_usaha: "produk", partner_id: UUID_2, name: "Dimas" }),
      storage: syncStore,
    });
    assert.equal(syncStore.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY), "produk");
    assert.ok(syncStore.getItem(AUTH_SESSION_STORAGE_KEY)?.includes("Dimas"));

    // Token non-JWT tetap fail-open tanpa menghapus profil sesi yang sudah ada
    assert.equal(syncStoredSessionFromToken({ token: "opaque-token-m3", storage: syncStore }), null);
    assert.ok(syncStore.getItem(AUTH_SESSION_STORAGE_KEY)?.includes("Dimas"));

    // Logout (token null/kosong) wajib membersihkan araya_auth_session & araya_partner_tipe_usaha
    const countBeforeClear = dispatched.length;
    assert.equal(syncStoredSessionFromToken({ token: null, storage: syncStore }), null);
    assert.equal(syncStore.getItem(AUTH_SESSION_STORAGE_KEY), null);
    assert.equal(syncStore.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY), null);
    assert.ok(dispatched.length > countBeforeClear);

    // HTTP 401 dari /api/m4/v1/auth/me wajib membersihkan profil sesi basi, sedangkan 500 tetap fail-open
    syncStoredSessionFromToken({ token: febyJwt, storage: syncStore });
    const res500 = await hydrateSessionFromAuthMe(async () => new Response(null, { status: 500 }), { token: febyJwt, storage: syncStore });
    assert.equal(res500?.name, "Feby");
    assert.ok(syncStore.getItem(AUTH_SESSION_STORAGE_KEY)?.includes("Feby"));

    const res401 = await hydrateSessionFromAuthMe(async () => new Response(null, { status: 401 }), { token: febyJwt, storage: syncStore });
    assert.equal(res401, null);
    assert.equal(syncStore.getItem(AUTH_SESSION_STORAGE_KEY), null);
    assert.equal(syncStore.getItem(PARTNER_TIPE_USAHA_STORAGE_KEY), null);
    assert.equal(clearStoredSessionProfile(syncStore), false);
  });

  it("#2, #3 FE, #8 FE memvalidasi notes, deskripsi item, batas total BigInt, dan validUntil opsional", () => {
    assert.equal(validateQuotationForm({ permintaanData: samplePermintaan, selectedCustomerId: UUID_2, items: [baseItem], quotationDate: "2026-12-28", validUntil: "", notes: "Catatan aman" }).isValid, true);
    assert.equal(validateQuotationForm({ permintaanData: samplePermintaan, selectedCustomerId: UUID_2, items: [baseItem], quotationDate: "2026-12-28", validUntil: "2026-12-20" }).isValid, false);
    assert.equal(validateQuotationForm({ permintaanData: samplePermintaan, selectedCustomerId: UUID_2, items: [baseItem], notes: "a".repeat(MAX_QUOTATION_NOTES_LENGTH + 1) }).isValid, false);
    assert.equal(validateQuotationForm({ permintaanData: samplePermintaan, selectedCustomerId: UUID_2, items: [{ ...baseItem, description: "x".repeat(MAX_QUOTATION_ITEM_DESC_LENGTH + 1) }] }).isValid, false);
    assert.equal(validateQuotationForm({ permintaanData: samplePermintaan, selectedCustomerId: UUID_2, items: [{ ...baseItem, quantity: 20, unit_price: 600_000_000_000, subtotal: 12_000_000_000_000 }] }).isValid, false);
    const lineA: QuotationLineItem = { ...baseItem, id: "qi-1" };
    assert.equal(haveQuotationItemsChanged([lineA], [{ ...lineA }]), false);
    assert.equal(haveQuotationItemsChanged([lineA], [{ ...lineA, unit_price: 6_000_000 }]), true);
    assert.ok(validateQuotationEditForm({ quotationDate: "2026-12-28", validUntil: "", notes: "a".repeat(MAX_QUOTATION_NOTES_LENGTH + 1), items: [lineA] }));
  });

  it("#6 & #9 memformat error.fields, menolak silent non-UUID create, dan omit items saat tidak berubah", async () => {
    const formatted = extractQuotationApiError(
      { error: { message: "Validasi gagal.", fields: { notes: "Maksimal 2000 karakter." } } },
      "Fallback"
    );
    assert.equal(formatted, "Validasi gagal. (Maksimal 2000 karakter.)");

    const invalidCreate = await createQuotationViaApi({
      permintaan: { ...samplePermintaan, id: "PMT-LOCAL-1" }, customerId: "CUST-LOCAL-1",
      customerName: "PT Lokal", quotationNumber: "PNW-1", quotationDate: "2026-12-28",
      validUntil: "", notes: "", items: [{ ...baseItem, product_service_id: "SVC-LOCAL-1" }],
      subtotal: 5_000_000, totalAmount: 5_000_000,
    });
    assert.equal(invalidCreate.ok, false);
    if (!invalidCreate.ok) assert.equal(invalidCreate.status, 422);

    const sentBodies: Array<Record<string, unknown>> = [];
    const quo: Quotation = {
      id: UUID_1, quotation_number: "PNW-202612-0001", customer_id: UUID_2, customer_name: "PT Maju",
      quotation_date: "2026-12-28", valid_until: undefined, status: "draf", subtotal: 5_000_000,
      discount_amount: 0, tax_amount: 0, total_amount: 5_000_000, notes: "Revisi catatan",
      items: [{ ...baseItem, id: "qi-1" }],
    };
    const mockFetch: typeof fetch = async (_input, init) => {
      sentBodies.push(JSON.parse(String(init?.body || "{}")));
      return new Response(
        JSON.stringify({ success: true, data: { ...quo, quotation_items: quo.items } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const resNoItems = await updateQuotationViaApi(quo, mockFetch, { includeItems: false });
    assert.equal(resNoItems.ok, true);
    assert.equal("items" in sentBodies[0], false);

    const resWithItems = await updateQuotationViaApi(quo, mockFetch, { includeItems: true });
    assert.equal(resWithItems.ok, true);
    assert.equal(Array.isArray(sentBodies[1].items), true);
  });

  it("#11 FE menolak stok kosong pada Produk namun tetap aman untuk stock undefined dan harga desimal", () => {
    assert.equal(parsePositivePriceToCents("15000.50"), BigInt(1_500_050));
    assert.equal(parsePositivePriceToCents("0"), null);
    assert.equal(parsePositivePriceToCents("abc"), null);
    assert.equal(parsePositivePriceToCents("15000.123"), null);

    const emptyStockErrors = validateProductForm({
      name: "Kertas A4", category: "Produk", price: "45000.50",
      description: "Kertas HVS 80gsm satu rim.", unit: "Rim", stock: "   ", isAdmin: false, isEdit: false,
    });
    assert.ok(emptyStockErrors.stock);
    assert.equal(emptyStockErrors.price, undefined);

    const longDescErrors = validateProductForm({
      name: "Kertas A4", category: "Produk", price: "45000",
      description: "a".repeat(251), unit: "Rim", stock: "5", isAdmin: false, isEdit: true,
    });
    assert.ok(longDescErrors.description);

    const omittedStockErrors = validateProductForm({
      name: "Kertas A4", category: "Produk", price: "45000",
      description: "Kertas HVS 80gsm satu rim.", unit: "Rim", isAdmin: false, isEdit: false,
    });
    assert.equal(omittedStockErrors.stock, undefined);
  });

  it("#14 mencegah duplikasi item Checkout, memuat pagination penuh, dan memvalidasi simulator M5", async () => {
    const invoice = mapApiInvoiceRowToRecord({
      id: UUID_1,
      invoice_number: "INV-202612-0001",
      items: [{ id: "li-1", description: "Laptop Kantor 14 Inci", quantity: 1, unit_price: "10000000.00" }],
    });
    assert.equal(invoice.items[0].name, "Laptop Kantor 14 Inci");
    assert.equal(invoice.items[0].description, undefined);

    let calls = 0;
    const pagedFetch: typeof fetch = async (input) => {
      calls += 1;
      const isFirst = String(input).includes("page=1");
      return new Response(
        JSON.stringify({ success: true, data: isFirst ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }], meta: { totalPages: 2 } }),
        { status: 200 }
      );
    };
    const paged = await fetchAllPaginatedPages<{ id: number }>({
      baseUrl: "/api/m4/v1/products?type=SERVICE",
      pageLimit: 2,
      fetchImpl: pagedFetch,
      fallbackError: "Gagal",
    });
    assert.equal(calls, 2);
    assert.equal(paged.ok, true);
    if (paged.ok) assert.equal(paged.rows.length, 3);

    const partnerOpts = buildM5PartnerOptions(partnerService.listVerified());
    assert.ok(partnerOpts.some((o) => /Partner Jasa Terverifikasi/i.test(o.label)));
    assert.ok(partnerOpts.some((o) => /Partner Produk/i.test(o.label)));

    const simErrors = validateM5SimulatorForm({
      partnerId: UUID_1,
      title: "Hi",
      customerName: "12345",
      customerPhone: "0812abc6789",
      customerEmail: "bukan-email",
      description: "ok",
    });
    assert.ok(simErrors.title);
    assert.ok(simErrors.customer_name);
    assert.ok(simErrors.phone);
    assert.ok(simErrors.customer_email);
    const simStrictErrors = validateM5SimulatorForm({
      partnerId: UUID_1,
      title: "Audit Sistem",
      customerName: "Al",
      customerPhone: "+628012345678",
      customerEmail: `${"a".repeat(95)}@ex.co`,
      description: "ok",
    });
    assert.ok(simStrictErrors.customer_name);
    assert.ok(simStrictErrors.phone);
    assert.ok(simStrictErrors.customer_email);
  });
});
