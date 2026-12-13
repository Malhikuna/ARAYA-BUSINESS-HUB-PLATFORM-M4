import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { wrapColumnText, buildProductReportPdfBytes } from '../../src/lib/export-product-pdf';
import { initialProducts } from '../../src/lib/data/mock-products';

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
    assert.ok(text.includes('NAMA JASA'));
    assert.ok(text.includes('SATUAN'));
    assert.ok(text.includes(jasaItems[0].name));
    assert.equal(text.includes(jasaItems[0].sku), false, 'PDF Jasa tidak boleh memuat kode SKU internal');
    assert.equal(text.includes('NAMA & SKU'), false, 'Header PDF Jasa tidak boleh menampilkan SKU');
  });

  it('harus menghasilkan dokumen PDF 1.4 khusus produk dengan SKU dan stok (PRD 4.5 & 7.1)', () => {
    const produkItems = initialProducts.filter((p) => p.category === 'Produk');
    const bytes = buildProductReportPdfBytes({
      products: produkItems,
      totalCount: produkItems.length,
      activeCount: produkItems.filter((p) => p.status === 'Aktif').length,
      businessMode: 'Produk',
      selectedCategory: 'Produk',
      selectedStatus: 'Semua status',
      searchTerm: '',
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.includes('Laporan Katalog Produk'));
    assert.ok(text.includes('NAMA & SKU'));
    assert.ok(text.includes('STOK'));
    assert.ok(text.includes(produkItems[0].sku));
  });
});
