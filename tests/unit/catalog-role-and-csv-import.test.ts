import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveCatalogBusinessMode } from "@/lib/product-filter";
import { findMatchingUnitPreset } from "@/components/produk/ProductCategoryUnitFields";
import {
  parseProductCsvContent,
  saveImportedProductsToStorage,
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
    // Override tipeUsaha dari M3 tetap menang atas role awal
    assert.equal(resolveCatalogBusinessMode("PARTNER_SERVICE", "produk", "Jasa"), "Produk");
  });

  it("mencocokkan satuan umum Produk/Jasa (case-insensitive) dan mendeteksi satuan manual", () => {
    assert.equal(findMatchingUnitPreset("unit", false), "Unit");
    assert.equal(findMatchingUnitPreset("Box", false), "Box");
    assert.equal(findMatchingUnitPreset("Galon", false), null);
    assert.equal(findMatchingUnitPreset("paket", true), "Paket");
    assert.equal(findMatchingUnitPreset("Sesi", true), "Sesi");
    assert.equal(findMatchingUnitPreset("Unit", true), null);
  });
});

describe("Impor CSV Katalog Adaptif Tipe Usaha & Penanganan Error Server (BR-02, PRD 4.5)", () => {
  it("memaksa semua baris CSV menjadi Jasa tanpa stok saat Partner Jasa mengimpor (format 4 kolom & 6 kolom)", () => {
    const simplifiedCsv = [
      "Nama Jasa,Harga,Deskripsi,Satuan",
      "Jasa Desain Banner,450000,Desain promosi sosial media,Paket",
    ].join("\n");
    const resSimple = parseProductCsvContent(simplifiedCsv, "Jasa");
    assert.equal(resSimple.error, null);
    assert.equal(resSimple.items.length, 1);
    assert.equal(resSimple.items[0].category, "Jasa");
    assert.equal(resSimple.items[0].stock, undefined);
    assert.equal(resSimple.items[0].price, "450000.00");
    assert.equal(resSimple.items[0].unit, "Paket");

    // CSV campuran berisi baris 'Produk' tetap dipaksa menjadi 'Jasa' tanpa stok (BR-02)
    const mixedCsv = [
      "Nama,Kategori,Harga,Deskripsi,Stok,Satuan",
      "Router Kantor,Produk,1200000,Router dual band,15,Unit",
    ].join("\n");
    const resMixed = parseProductCsvContent(mixedCsv, "Jasa");
    assert.equal(resMixed.error, null);
    assert.equal(resMixed.items[0].category, "Jasa");
    assert.equal(resMixed.items[0].stock, undefined);
    assert.equal(resMixed.items[0].price, "1200000.00");
  });

  it("memaksa semua baris CSV menjadi Produk dengan stok saat Partner Produk mengimpor", () => {
    const simplifiedCsv = [
      "Nama Produk,Harga,Deskripsi,Stok,Satuan",
      "Mouse Wireless,185000,Mouse ergonomis kantor,25,Unit",
    ].join("\n");
    const resSimple = parseProductCsvContent(simplifiedCsv, "Produk");
    assert.equal(resSimple.error, null);
    assert.equal(resSimple.items[0].category, "Produk");
    assert.equal(resSimple.items[0].stock, 25);
    assert.equal(resSimple.items[0].unit, "Unit");

    const mixedCsv = [
      "Nama,Kategori,Harga,Deskripsi,Stok,Satuan",
      "Konsultasi IT,Jasa,750000,Layanan konsultasi,8,Paket",
    ].join("\n");
    const resMixed = parseProductCsvContent(mixedCsv, "Produk");
    assert.equal(resMixed.items[0].category, "Produk");
    assert.equal(resMixed.items[0].stock, 8);
  });

  it("mengembalikan error jujur saat server menolak bulk import (409/400/network) dan sukses pada 201", async () => {
    const sampleItems: ProductItem[] = [
      {
        id: "ITEM-1",
        sku: "PRD-MOU-01",
        name: "Mouse Wireless",
        category: "Produk",
        price: "185000.00",
        description: "Mouse ergonomis",
        status: "Aktif",
        stock: 10,
        unit: "Unit",
      },
      {
        id: "ITEM-2",
        sku: "SRV-DES-02",
        name: "Jasa Desain Logo",
        category: "Jasa",
        price: "750000.00",
        description: "Desain logo usaha",
        status: "Aktif",
        unit: "Paket",
      },
    ];

    const duplicateFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "DUPLICATE_SKU",
            message: "Produk atau jasa dengan SKU 'PRD-MOU-01' sudah terdaftar.",
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      );
    const dupRes = await saveImportedProductsToStorage(sampleItems, duplicateFetch);
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.insertedCount, 0);
    assert.ok(dupRes.error?.includes("PRD-MOU-01"));

    const netErrFetch: typeof fetch = async () => {
      throw new Error("ECONNREFUSED");
    };
    const netRes = await saveImportedProductsToStorage(sampleItems, netErrFetch);
    assert.equal(netRes.ok, false);
    assert.ok(netRes.error?.includes("Gagal terhubung ke server"));

    let sentPayload: Array<Record<string, unknown>> = [];
    const okFetch: typeof fetch = async (_input, init) => {
      sentPayload = JSON.parse(String(init?.body || "[]"));
      return new Response(
        JSON.stringify({ success: true, data: { total_inserted: 2, items: [] } }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };
    const okRes = await saveImportedProductsToStorage(sampleItems, okFetch);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.insertedCount, 2);
    assert.equal(sentPayload[0].sku, "PRD-MOU-01");
    assert.equal(sentPayload[0].price, "185000.00");
    assert.equal("sku" in sentPayload[1], false);
    assert.equal(sentPayload[1].stock, 0);
  });
});
