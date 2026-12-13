import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { wrapColumnText, buildProductReportPdfBytes } from '../../src/lib/export-product-pdf';
import { estimatePdfTextWidth, MARGIN_X } from '../../src/lib/pdf-tabular-builder';
import { initialProducts } from '../../src/lib/data/mock-products';
import { SEEDED_PARTNER_PRODUK_ID } from '../../src/lib/services/partner-directory';

describe('Product PDF Export Utility', () => {
  it('harus memecah teks kolom panjang sesuai batas karakter', () => {
    const lines = wrapColumnText('Software ERP Cloud Enterprise Solution', 20);
    assert.ok(lines.length >= 2);
    for (const line of lines) {
      assert.ok(line.length <= 20);
    }
  });

  it("harus menghasilkan dokumen PDF 1.4 untuk katalog jasa tanpa membocorkan SKU (TB-06)", () => {
    const jasaItems = initialProducts.filter((p) => p.category === 'Jasa');
    const bytes = buildProductReportPdfBytes({
      products: jasaItems,
      totalCount: jasaItems.length,
      activeCount: jasaItems.filter((p) => p.status === 'Aktif').length,
      businessMode: 'Jasa',
      selectedCategory: 'Jasa',
      selectedStatus: 'Aktif',
      searchTerm: '',
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.includes('Kategori: Jasa | Status: Aktif | Cari: Semua'));
    assert.ok(text.includes('Laporan Katalog Jasa'));
    assert.ok(text.includes('Nama Layanan Jasa'));
    assert.ok(text.includes('Satuan Layanan'));
    assert.ok(text.includes('TOTAL JASA TERDAFTAR'));
    assert.ok(text.includes(jasaItems[0].name));
    assert.equal(text.includes(jasaItems[0].sku), false, 'PDF Jasa tidak boleh memuat kode SKU internal');
    assert.equal(text.includes('Nama & SKU'), false, 'Header PDF Jasa tidak boleh menampilkan SKU');
  });

  it('harus menghasilkan dokumen PDF 1.4 khusus produk dengan SKU, stok ribuan bertitik, dan label seragam', () => {
    const produkItems = [
      { ...initialProducts.find((p) => p.category === 'Produk')!, stock: 1200, unit: 'Lembar' },
    ];
    const bytes = buildProductReportPdfBytes({
      products: produkItems,
      totalCount: produkItems.length,
      activeCount: 1,
      businessMode: 'Produk',
      selectedCategory: 'Produk',
      selectedStatus: 'Semua status',
      searchTerm: '',
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.includes('Laporan Katalog Produk'));
    assert.ok(text.includes('Nama & SKU'));
    assert.ok(text.includes('Stok'));
    assert.ok(text.includes('TOTAL PRODUK TERDAFTAR'));
    assert.ok(text.includes('1.200 Lembar'));
    assert.ok(text.includes(produkItems[0].sku));
  });

  it('mode Admin selaras penuh dengan pratinjau (TOTAL ITEM TERDAFTAR, Kategori / Stok) & kolom Harga Acuan tidak menabrak Status', () => {
    const bytes = buildProductReportPdfBytes({
      products: [
        {
          id: 'item-admin-1',
          partnerId: SEEDED_PARTNER_PRODUK_ID,
          sku: 'PRD-PAYG-015',
          name: 'Payung Lipat Otomatis Unpas Anti UV',
          category: 'Produk',
          price: '55000.00',
          description: 'Payung lipat 3 bukaan otomatis',
          status: 'Aktif',
          stock: 1100,
          unit: 'Buah',
        },
      ],
      totalCount: 27,
      activeCount: 27,
      businessMode: 'Semua',
      isAdmin: true,
      selectedCategory: 'Semua kategori',
      selectedStatus: 'Semua status',
      searchTerm: '',
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes('TOTAL ITEM TERDAFTAR'));
    assert.ok(text.includes('27 Item katalog'));
    assert.equal(text.includes('TOTAL PRODUK & JASA'), false);
    assert.ok(text.includes('Kategori / Stok'));
    assert.ok(text.includes('Produk \\(1.100 Buah\\)'));

    // Pastikan tepi kanan kolom Harga Acuan (x: MARGIN_X + 308, width: 68) memiliki jarak aman sebelum Status (x: MARGIN_X + 392)
    const hargaColX = MARGIN_X + 308;
    const hargaColWidth = 68;
    const statusColX = MARGIN_X + 392;
    const headerWidth = estimatePdfTextWidth('Harga Acuan', 'F2', 7.6);
    const headerStartX = Math.max(hargaColX, hargaColX + hargaColWidth - headerWidth);
    const headerRightEdge = headerStartX + headerWidth;
    assert.ok(statusColX - headerRightEdge >= 14, 'Header Harga Acuan tidak boleh menempel/menabrak Status');
  });

  it('satuan 12 karakter (Produk, Jasa, dan Admin) membungkus rapi & pesan kosong sesuai status filter', () => {
    const servicePdf = new TextDecoder().decode(
      buildProductReportPdfBytes({
        products: [
          {
            ...initialProducts.find((p) => p.category === 'Jasa')!,
            unit: 'Paketbulanan',
          },
        ],
        totalCount: 1,
        activeCount: 1,
        businessMode: 'Jasa',
        selectedCategory: 'Jasa',
        selectedStatus: 'Semua status',
        searchTerm: '',
      })
    );
    assert.ok(servicePdf.includes('Per Paketbulanan'));

    const emptyNoFilter = new TextDecoder().decode(
      buildProductReportPdfBytes({
        products: [],
        totalCount: 0,
        activeCount: 0,
        businessMode: 'Produk',
        selectedCategory: 'Produk',
        selectedStatus: 'Semua status',
        searchTerm: '',
      })
    );
    assert.ok(emptyNoFilter.includes('Belum ada data produk.'));

    const emptyFiltered = new TextDecoder().decode(
      buildProductReportPdfBytes({
        products: [],
        totalCount: 0,
        activeCount: 0,
        businessMode: 'Produk',
        selectedCategory: 'Produk',
        selectedStatus: 'Aktif',
        searchTerm: '',
      })
    );
    assert.ok(emptyFiltered.includes('Tidak ada data produk yang sesuai dengan filter pencarian.'));
  });
});
