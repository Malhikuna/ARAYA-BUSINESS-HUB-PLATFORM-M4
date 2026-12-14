import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterAndSortProducts,
  isRecentProductItem,
  resolveCatalogBusinessMode,
} from "@/lib/product-filter";
import { mapServerProductFieldErrors, validateProductForm, MAX_PRODUCT_UNIT_LENGTH } from "@/lib/product-form-validation";
import { findMatchingUnitPreset, sanitizeCustomUnitInput } from "@/components/produk/ProductCategoryUnitFields";
import { createProductSchema } from "@/lib/services/product.schema";
import { formatRibuan } from "@/lib/format";
import {
  deleteProductFromStorage,
  resolveCatalogBearerHeader,
  saveNewProductToStorage,
  saveUpdatedProductToStorage,
} from "@/lib/data/mock-products";
import type { ProductItem } from "@/types/product";

describe("Katalog Role Lock & Admin Business Mode Switcher (BR-02, TB-06)", () => {
  it("mengizinkan Admin berpindah bebas antara Semua, Produk, dan Jasa", () => {
    assert.equal(resolveCatalogBusinessMode("ADMIN", null, "Semua"), "Semua");
    assert.equal(resolveCatalogBusinessMode("ADMIN", null, "Produk"), "Produk");
    assert.equal(resolveCatalogBusinessMode("ADMIN", null, "Jasa"), "Jasa");
  });

  it("mengunci Partner Produk dan Partner Jasa ke tipe usahanya meski query/fallback berbeda", () => {
    assert.equal(resolveCatalogBusinessMode("PARTNER_PRODUCT", "produk", "Jasa"), "Produk");
    assert.equal(resolveCatalogBusinessMode("PARTNER_PRODUCT", "produk", "Semua"), "Produk");
    assert.equal(resolveCatalogBusinessMode("PARTNER_SERVICE", "jasa", "Produk"), "Jasa");
    assert.equal(resolveCatalogBusinessMode("PARTNER_SERVICE", "jasa", "Semua"), "Jasa");
    assert.equal(resolveCatalogBusinessMode("PARTNER_SERVICE", "produk", "Jasa"), "Produk");
  });

  it("mencocokkan satuan umum Produk/Jasa (case-insensitive) dan menyanitasi satuan manual hanya huruf maks 12 karakter", () => {
    assert.equal(findMatchingUnitPreset("unit", false), "Unit");
    assert.equal(findMatchingUnitPreset("Box", false), "Box");
    assert.equal(findMatchingUnitPreset("Galon", false), null);
    assert.equal(findMatchingUnitPreset("paket", true), "Paket");
    assert.equal(findMatchingUnitPreset("Sesi", true), "Sesi");
    assert.equal(findMatchingUnitPreset("Unit", true), null);

    // Satuan manual hanya huruf dan maksimal 12 huruf
    assert.equal(sanitizeCustomUnitInput("Piye Tenan! @ #"), "PiyeTenan");
    assert.equal(sanitizeCustomUnitInput("# @ meme 123"), "meme");
    assert.equal(sanitizeCustomUnitInput("EksemplarBukuTahunan"), "EksemplarBuk");
    assert.equal(sanitizeCustomUnitInput("EksemplarBukuTahunan").length, MAX_PRODUCT_UNIT_LENGTH);

    // Format stok ribuan bertitik
    assert.equal(formatRibuan("0"), "0");
    assert.equal(formatRibuan("1000"), "1.000");
    assert.equal(formatRibuan("100000"), "100.000");
    assert.equal(formatRibuan("999999"), "999.999");
  });

  it("tidak mencocokkan SKU tersembunyi saat pencarian di mode Partner Jasa (TB-06)", () => {
    const sampleItems: ProductItem[] = [
      {
        id: "1",
        sku: "SRV-AUD-001",
        name: "Audit Sistem Keamanan",
        category: "Jasa",
        price: "3500000.00",
        description: "Evaluasi keamanan aplikasi web",
        status: "Aktif",
        unit: "Paket",
      },
      {
        id: "2",
        sku: "PRD-LPT-001",
        name: "Laptop Kantor 14 Inci",
        category: "Produk",
        price: "8900000.00",
        description: "Laptop operasional kantor",
        status: "Aktif",
        stock: 10,
        unit: "Unit",
      },
    ];

    const jasaBySku = filterAndSortProducts(sampleItems, {
      businessMode: "Jasa",
      searchTerm: "SRV-AUD",
      selectedCategory: "Semua kategori",
      selectedStatus: "Semua status",
      selectedStock: "Semua stok",
      selectedUnit: "Semua satuan",
      selectedPrice: "Semua harga",
    });
    assert.equal(jasaBySku.length, 0);

    const produkBySku = filterAndSortProducts(sampleItems, {
      businessMode: "Produk",
      searchTerm: "PRD-LPT",
      selectedCategory: "Semua kategori",
      selectedStatus: "Semua status",
      selectedStock: "Semua stok",
      selectedUnit: "Semua satuan",
      selectedPrice: "Semua harga",
    });
    assert.equal(produkBySku.length, 1);
  });
});

describe("Auto-SKU Sistem & Payload Desimal Katalog (PRD v4.2 Bab 4.2 #1, NFR-04)", () => {
  it("saveNewProductToStorage tidak mengirim SKU manual dan mengirim harga sebagai string desimal", async () => {
    let sentBody: Record<string, unknown> = {};
    const okFetch: typeof fetch = async (_input, init) => {
      sentBody = JSON.parse(String(init?.body || "{}"));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: "11111111-1111-4111-8111-111111111111",
            sku: "PRD-202612-4321",
            name: "Mouse Wireless",
            type: "PRODUCT",
            price: "185000.00",
            description: "Mouse ergonomis kantor",
            is_active: true,
            stock: 10,
            unit: "Unit",
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };

    const res = await saveNewProductToStorage(
      {
        id: "ITEM-1",
        sku: "",
        name: "Mouse Wireless",
        category: "Produk",
        price: "185000.00",
        description: "Mouse ergonomis kantor",
        status: "Aktif",
        stock: 10,
        unit: "Unit",
      },
      okFetch
    );
    assert.equal(res.ok, true);
    assert.equal("sku" in sentBody, false);
    assert.equal(sentBody.price, "185000.00");
    assert.equal(res.item?.sku, "PRD-202612-4321");
  });
});

describe("Auth Role Katalog & Penanganan Error Jujur CRUD (BR-03, BR-04, BR-05)", () => {
  it("memilih Bearer token sesuai role aktif dan memblokir fallback mock di production", () => {
    assert.equal(
      resolveCatalogBearerHeader({ activeRole: "PARTNER_PRODUCT", allowMockFallback: true, storedToken: null }),
      "Bearer mock-partner-product-token"
    );
    assert.equal(
      resolveCatalogBearerHeader({ activeRole: "PARTNER_SERVICE", allowMockFallback: true, storedToken: null }),
      "Bearer mock-partner-token"
    );
    assert.equal(
      resolveCatalogBearerHeader({ activeRole: "ADMIN", allowMockFallback: true, storedToken: null }),
      "Bearer mock-admin-token"
    );
    assert.equal(
      resolveCatalogBearerHeader({ activeRole: "PARTNER_PRODUCT", allowMockFallback: false, storedToken: null }),
      undefined
    );
    assert.equal(
      resolveCatalogBearerHeader({ activeRole: "PARTNER_PRODUCT", allowMockFallback: false, storedToken: "jwt-real-123" }),
      "Bearer jwt-real-123"
    );
  });

  it("mengembalikan error jujur saat POST/PATCH/DELETE ditolak server (termasuk BR-05 CANNOT_DELETE_PRODUCT)", async () => {
    const sample: ProductItem = {
      id: "11111111-1111-4111-8111-111111111111",
      sku: "PRD-TST-001",
      name: "12345",
      category: "Produk",
      price: "150000.00",
      description: "Deskripsi produk contoh untuk pengujian validasi",
      status: "Aktif",
      stock: 5,
      unit: "Unit",
    };

    const failPostFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Data belum lengkap atau tidak valid.",
            fields: { name: "Nama produk/jasa tidak boleh hanya berupa angka." },
          },
        }),
        { status: 422, headers: { "Content-Type": "application/json" } }
      );
    const postRes = await saveNewProductToStorage(sample, failPostFetch);
    assert.equal(postRes.ok, false);
    assert.equal(postRes.status, 422);
    assert.equal(postRes.fields?.name, "Nama produk/jasa tidak boleh hanya berupa angka.");

    const failPatchFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "FORBIDDEN", message: "Anda tidak memiliki akses ke produk/jasa partner lain." },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    const patchRes = await saveUpdatedProductToStorage(sample, failPatchFetch);
    assert.equal(patchRes.ok, false);
    assert.equal(patchRes.status, 403);

    const failDeleteTxFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "CANNOT_DELETE_PRODUCT",
            message: "Produk/jasa tidak dapat dihapus karena tercatat dalam riwayat transaksi.",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    const delRes = await deleteProductFromStorage(sample.id, failDeleteTxFetch);
    assert.equal(delRes.ok, false);
    assert.equal(delRes.code, "CANNOT_DELETE_PRODUCT");
    assert.ok(delRes.message?.includes("Nonaktif"));
  });

  it("memvalidasi nama sesuai Zod BE dan deskripsi min. 10 karakter tanpa input SKU manual (PRD 4.5, TB-06, BR-04)", () => {
    const invalidProduk = validateProductForm({
      name: "12345",
      category: "Produk",
      price: "150000",
      unit: "Unit",
      description: "Pendek",
      isAdmin: false,
      isEdit: false,
    });
    assert.ok(invalidProduk.name?.includes("angka"));
    assert.ok(invalidProduk.description?.includes("10"));

    const shortNameProduk = validateProductForm({
      name: "AB",
      category: "Produk",
      price: "150000",
      unit: "Unit",
      description: "Deskripsi produk lengkap lebih dari 10 karakter",
      isAdmin: false,
      isEdit: false,
    });
    assert.ok(shortNameProduk.name?.includes("3"));

    const validProduk = validateProductForm({
      name: "Laptop Kantor 14 Inci",
      category: "Produk",
      price: "8900000",
      unit: "Unit",
      description: "Laptop bisnis layar 14 inci dengan garansi resmi 2 tahun.",
      isAdmin: false,
      isEdit: false,
    });
    assert.deepEqual(validProduk, {});

    const validJasa = validateProductForm({
      name: "Jasa Audit Keamanan Aplikasi",
      category: "Jasa",
      price: "2500000",
      unit: "Paket",
      description: "Audit menyeluruh keamanan aplikasi web dan API perusahaan.",
      isAdmin: false,
      isEdit: false,
    });
    assert.deepEqual(validJasa, {});

    const mappedFields = mapServerProductFieldErrors({ name: "Nama produk/jasa minimal 3 karakter." });
    assert.equal(mappedFields?.name, "Nama produk/jasa minimal 3 karakter.");

    // Mode Admin tambah kosong tidak boleh memunculkan error phantom "category" (kategori tersembunyi)
    const emptyAdmin = validateProductForm({
      partnerId: "",
      name: "",
      category: "",
      price: "",
      unit: "",
      description: "",
      isAdmin: true,
      isEdit: false,
    });
    assert.ok(emptyAdmin.partnerId);
    assert.equal(emptyAdmin.category, undefined);

    // Menolak satuan berisi simbol/angka/spasi atau > 12 huruf serta stok > 999.999 di FE & BE
    const badUnitAndStock = validateProductForm({
      name: "Kertas HVS A4",
      category: "Produk",
      price: "55000",
      unit: "# @ meme",
      stock: "1000000",
      description: "Kertas HVS A4 80 gram untuk cetak dokumen kantor.",
      isAdmin: false,
      isEdit: false,
    });
    assert.ok(badUnitAndStock.unit?.includes("huruf"));
    assert.ok(badUnitAndStock.stock?.includes("999.999"));

    assert.equal(
      createProductSchema.safeParse({
        name: "Kertas HVS A4",
        type: "PRODUCT",
        price: "55000.00",
        unit: "Piye Tenan! @",
        stock: 10,
      }).success,
      false
    );
    assert.equal(
      createProductSchema.safeParse({
        name: "Kertas HVS A4",
        type: "PRODUCT",
        price: "55000.00",
        unit: "Rim",
        stock: 1000000,
      }).success,
      false
    );
  });

  it("menghitung badge item baru dalam 24 jam termasuk saat jam server sedikit di depan browser", () => {
    const now = new Date("2026-12-14T16:00:00.000Z").getTime();
    assert.equal(isRecentProductItem("2026-12-14T16:00:00.000Z", now), true);
    assert.equal(isRecentProductItem("2026-12-14T16:00:03.000Z", now), true);
    assert.equal(isRecentProductItem("2026-12-14T10:00:00.000Z", now), true);
    assert.equal(isRecentProductItem("2026-12-13T15:59:59.000Z", now), false);
    assert.equal(isRecentProductItem(undefined, now), false);
  });

  it("opsi B menempatkan item Nonaktif baru (<= 24 jam) di atas dan Nonaktif lama (> 24 jam) di bawah", () => {
    const now = new Date("2026-12-14T16:00:00.000Z").getTime();
    const sorted = filterAndSortProducts(
      [
        {
          id: "old-inactive",
          sku: "PRD-OLD-0",
          name: "Produk Nonaktif Lama",
          category: "Produk",
          price: "50000.00",
          description: "Item nonaktif lebih dari 24 jam",
          status: "Nonaktif",
          stock: 1,
          unit: "Unit",
          createdAt: "2026-12-10T10:00:00.000Z",
        },
        {
          id: "old-active",
          sku: "PRD-ACT-1",
          name: "Produk Aktif Lama",
          category: "Produk",
          price: "75000.00",
          description: "Item aktif reguler",
          status: "Aktif",
          stock: 5,
          unit: "Unit",
          createdAt: "2026-12-12T10:00:00.000Z",
        },
        {
          id: "fresh-inactive",
          sku: "PRD-NEW-2",
          name: "Produk Nonaktif Baru",
          category: "Produk",
          price: "90000.00",
          description: "Baru ditambahkan berstatus nonaktif",
          status: "Nonaktif",
          stock: 2,
          unit: "Unit",
          createdAt: "2026-12-14T15:55:00.000Z",
        },
      ],
      {
        businessMode: "Produk",
        searchTerm: "",
        selectedCategory: "Semua kategori",
        selectedStatus: "Semua status",
        selectedStock: "Semua stok",
        selectedUnit: "Semua satuan",
        selectedPrice: "Semua harga",
        nowMs: now,
      }
    );

    assert.deepEqual(
      sorted.map((item) => item.id),
      ["fresh-inactive", "old-active", "old-inactive"]
    );
  });
});
