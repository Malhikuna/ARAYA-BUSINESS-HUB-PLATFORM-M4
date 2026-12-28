import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductSchema, updateProductSchema } from '../../src/lib/services/product.schema';
import { createQuotationSchema, updateQuotationSchema } from '../../src/lib/services/quotation.schema';
import { createServiceRequestSchema } from '../../src/lib/services/service-request.schema';
import {
  checkoutInvoiceSchema,
  InvoiceOrderValidationError,
  serializeInvoiceRecord,
  serializeOrderRecord,
} from '../../src/lib/services/invoice-order.schema';
import { handleInvoiceOrderError } from '../../src/lib/services/invoice-order-http';
import { buildDueDateFromToday } from '../../src/lib/services/invoice.service';
import { getTodayWibIsoDate } from '../../src/lib/invoice-order-helpers';

const VALID_UUID = '00000000-0000-4000-8000-000000000001';

describe('BE Sync Audit v4.2 Unit Test Suite (Temuan #1, #3, #4, #8, #10, #11, #13, #15)', () => {
  it('Temuan #1 & #11: Product description wajib 10–250 karakter dan stock kosong/null ditolak', () => {
    const missingDesc = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      type: 'PRODUCT',
      price: '150000.00',
    });
    assert.equal(missingDesc.success, false);

    const shortDesc = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'Pendek',
      type: 'PRODUCT',
      price: '150000.00',
    });
    assert.equal(shortDesc.success, false);

    const longDesc = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'A'.repeat(251),
      type: 'PRODUCT',
      price: '150000.00',
    });
    assert.equal(longDesc.success, false);

    const emptyStock = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'Deskripsi produk valid minimal sepuluh huruf.',
      type: 'PRODUCT',
      price: '150000.00',
      stock: '',
    });
    assert.equal(emptyStock.success, false);

    const nullStock = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'Deskripsi produk valid minimal sepuluh huruf.',
      type: 'PRODUCT',
      price: '150000.00',
      stock: null,
    });
    assert.equal(nullStock.success, false);

    const validProduct = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'Deskripsi produk valid minimal sepuluh huruf.',
      type: 'PRODUCT',
      price: '150000.00',
      stock: 0,
    });
    assert.equal(validProduct.success, true);

    const boolStock = createProductSchema.safeParse({
      name: 'Produk Uji Valid',
      description: 'Deskripsi produk valid minimal sepuluh huruf.',
      type: 'PRODUCT',
      price: '150000.00',
      stock: false,
    });
    assert.equal(boolStock.success, false);

    const partialPatchWithoutStock = updateProductSchema.safeParse({
      name: 'Produk Uji Revisi',
    });
    assert.equal(partialPatchWithoutStock.success, true);
    if (partialPatchWithoutStock.success) {
      assert.equal(partialPatchWithoutStock.data.stock, undefined);
    }
  });

  it('Temuan #3 & #8: Quotation menolak total overflow Decimal(15,2) dan menerima valid_until null saat create', () => {
    const overflowItem = createQuotationSchema.safeParse({
      service_request_id: VALID_UUID,
      valid_until: null,
      items: [{ product_service_id: VALID_UUID, quantity: 100, unit_price: 999_999_999_999 }],
    });
    assert.equal(overflowItem.success, false);

    const overflowTotal = updateQuotationSchema.safeParse({
      items: [
        { product_service_id: VALID_UUID, quantity: 6, unit_price: 999_999_999_999 },
        { product_service_id: VALID_UUID, quantity: 6, unit_price: 999_999_999_999 },
      ],
    });
    assert.equal(overflowTotal.success, false);

    const validNullable = createQuotationSchema.safeParse({
      service_request_id: VALID_UUID,
      valid_until: null,
      items: [{ product_service_id: VALID_UUID, quantity: 2, unit_price: 500_000 }],
    });
    assert.equal(validNullable.success, true);

    const extremeUnitPrice = createQuotationSchema.safeParse({
      service_request_id: VALID_UUID,
      items: [{ product_service_id: VALID_UUID, quantity: 1, unit_price: 1e308 }],
    });
    assert.equal(extremeUnitPrice.success, false);

    const extremeNegativeUnitPrice = createQuotationSchema.safeParse({
      service_request_id: VALID_UUID,
      items: [{ product_service_id: VALID_UUID, quantity: 1, unit_price: -1e308 }],
    });
    assert.equal(extremeNegativeUnitPrice.success, false);
  });

  it('Temuan #4: Service Request & Checkout M5 menyamakan validasi nama/WA/email/alamat dengan Master Pelanggan', () => {
    const badSr = createServiceRequestSchema.safeParse({
      partner_id: VALID_UUID,
      customer_name: 'Bo',
      phone: '08123456',
      title: 'Butuh Desain Logo',
    });
    assert.equal(badSr.success, false);

    const alphaPhoneSr = createServiceRequestSchema.safeParse({
      partner_id: VALID_UUID,
      customer_name: 'Budi Santoso',
      phone: 'abc081234567890',
      title: 'Butuh Desain Logo',
    });
    assert.equal(alphaPhoneSr.success, false);

    const goodSr = createServiceRequestSchema.safeParse({
      partner_id: VALID_UUID,
      customer_name: 'Budi Santoso',
      phone: '081234567890',
      title: 'Butuh Desain Logo',
    });
    assert.equal(goodSr.success, true);
    if (goodSr.success) {
      assert.equal(goodSr.data.customer_phone, '+6281234567890');
    }

    const badCheckout = checkoutInvoiceSchema.safeParse({
      partner_id: VALID_UUID,
      customer_name: '12345',
      customer_phone: '021-5551234',
      shipping_address: 'A'.repeat(161),
      items: [{ product_service_id: VALID_UUID, quantity: 1 }],
    });
    assert.equal(badCheckout.success, false);

    const goodCheckout = checkoutInvoiceSchema.safeParse({
      partner_id: VALID_UUID,
      customer_name: 'Siti Aminah',
      customer_phone: '081398765432',
      shipping_address: 'Jl. Merdeka No. 10, Bandung',
      items: [{ product_service_id: VALID_UUID, quantity: 2 }],
    });
    assert.equal(goodCheckout.success, true);
    if (goodCheckout.success) {
      assert.equal(goodCheckout.data.customer_phone, '+6281398765432');
    }
  });

  it('Temuan #10: handleInvoiceOrderError mengembalikan HTTP 422 untuk InvoiceOrderValidationError', () => {
    const res = handleInvoiceOrderError(
      new InvoiceOrderValidationError('Input tidak valid', { kode: 'Harus 8 digit' }),
      'trace-test',
      'Fallback'
    );
    assert.equal(res.status, 422);
  });

  it('Temuan #13: serializeInvoiceRecord & serializeOrderRecord memakai partner_profiles.nama_usaha', () => {
    const inv = serializeInvoiceRecord({
      partner_id: '00000000-0000-4000-8000-999999999999',
      status: 'UNPAID',
      invoice_date: '2026-12-28',
      due_date: '2027-01-04',
      subtotal: '100000.00',
      discount_amount: '0.00',
      tax_amount: '0.00',
      total_amount: '100000.00',
      partner_profiles: { tipe_usaha: 'jasa', nama_usaha: 'CV Mitra Baru Nusantara' },
    });
    assert.equal(inv.partner_name, 'CV Mitra Baru Nusantara');

    const ord = serializeOrderRecord({
      partner_id: '00000000-0000-4000-8000-999999999999',
      status: 'NEW',
      subtotal: '100000.00',
      discount_amount: '0.00',
      tax_amount: '0.00',
      total_amount: '100000.00',
      partner_profiles: { tipe_usaha: 'produk', nama_usaha: 'Toko Baru Sejahtera' },
    });
    assert.equal(ord.partner_name, 'Toko Baru Sejahtera');
  });

  it('Temuan #15: buildDueDateFromToday memakai tanggal hari ini di zona waktu WIB (Asia/Jakarta)', () => {
    const { invoiceDate, dueDate } = buildDueDateFromToday(7);
    assert.equal(invoiceDate.toISOString().split('T')[0], getTodayWibIsoDate());
    assert.equal(dueDate.getTime() - invoiceDate.getTime(), 7 * 86400000);
  });
});
