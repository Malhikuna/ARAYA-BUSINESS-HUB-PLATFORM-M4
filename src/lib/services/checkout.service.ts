import { prisma } from '../prisma';
import { getPhoneLookupVariants, toCanonicalIndonesianPhone } from '../phone-format';
import { calculateQuotationTotals } from './calculation.service';
import { resolveDbUuid } from './partner-profile.service';
import { buildM5TrackUrl, DEFAULT_INVOICE_DUE_DAYS } from '../invoice-order-helpers';
import {
  buildDueDateFromToday,
  generateInvoiceNumber,
  generateUniqueTrackingCode,
  INVOICE_INCLUDE,
} from './invoice.service';
import {
  checkoutInvoiceSchema,
  InvoiceOrderForbiddenError,
  InvoiceOrderUnprocessableError,
  InvoiceOrderValidationError,
  serializeInvoiceRecord,
} from './invoice-order.schema';

/**
 * Checkout produk dari Etalase Modul 5 (X-Service-Key):
 * Wajib shipping_address (BR-11), validasi kecukupan stok (tanpa pengurangan otomatis; stok dikelola manual oleh Partner),
 * upsert pelanggan per (partner_id, phone), dan terbitkan Invoice Belum lunas + kode lacak 8 digit
 * (Order baru terbentuk setelah webhook Midtrans menyatakan Lunas).
 */
export async function createCheckoutInvoice(rawInput: unknown) {
  const parsed = checkoutInvoiceSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'root';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new InvoiceOrderValidationError('Data checkout tidak valid.', fields);
  }

  const data = parsed.data;
  const targetPartnerId = resolveDbUuid(data.partner_id, 'partner');
  const partner = await prisma.partner_profiles.findUnique({
    where: { partner_id: targetPartnerId },
    select: { partner_id: true, tipe_usaha: true, is_verified: true },
  });

  if (!partner) {
    throw new InvoiceOrderValidationError('Partner tujuan tidak ditemukan.', {
      partner_id: `Partner '${data.partner_id}' tidak terdaftar.`,
    });
  }
  if (!partner.is_verified) {
    throw new InvoiceOrderForbiddenError('Partner tujuan belum terverifikasi.');
  }
  if (partner.tipe_usaha !== 'produk') {
    throw new InvoiceOrderForbiddenError('Checkout produk hanya dapat diproses untuk Partner bertipe Produk.');
  }

  const qtyByProductId = new Map<string, number>();
  for (const item of data.items) {
    qtyByProductId.set(item.product_service_id, (qtyByProductId.get(item.product_service_id) ?? 0) + item.quantity);
  }
  const productIds = Array.from(qtyByProductId.keys());
  const normalizedEmail = data.customer_email?.trim() ? data.customer_email.trim().toLowerCase() : null;
  const { invoiceDate, dueDate } = buildDueDateFromToday(DEFAULT_INVOICE_DUE_DAYS);

  const created = await prisma.$transaction(async (tx) => {
    const products = await tx.products_services.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, type: true, is_active: true, partner_id: true, price: true, stock: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const pid of productIds) {
      const prod = productMap.get(pid);
      if (!prod) {
        throw new InvoiceOrderValidationError('Produk tidak ditemukan.', {
          items: `Produk dengan ID '${pid}' tidak terdaftar.`,
        });
      }
      if (prod.partner_id !== partner.partner_id || prod.type !== 'PRODUCT' || !prod.is_active) {
        throw new InvoiceOrderValidationError('Produk tidak valid untuk checkout Partner ini.', {
          items: `Item '${prod.name}' bukan Produk aktif milik Partner.`,
        });
      }
      const requestedQty = qtyByProductId.get(pid) ?? 0;
      // PRD v4.2 (BR-07, BR-11, Bab 4.2 #4): validasi stok saja; pengurangan stok dikelola manual oleh Partner di Katalog
      if (prod.stock < requestedQty) {
        throw new InvoiceOrderUnprocessableError(
          `Stok produk '${prod.name}' tidak mencukupi (tersedia ${prod.stock}, diminta ${requestedQty}).`,
          'STOCK_INSUFFICIENT'
        );
      }
    }

    const canonicalPhone = toCanonicalIndonesianPhone(data.customer_phone);
    const phoneVariants = getPhoneLookupVariants(data.customer_phone);
    const existingCustomer = await tx.customers.findFirst({
      where: { partner_id: partner.partner_id, phone: { in: phoneVariants } },
    });

    const customerId = existingCustomer
      ? (
          await tx.customers.update({
            where: { id: existingCustomer.id },
            data: {
              address: existingCustomer.address || data.shipping_address,
              ...(normalizedEmail && !existingCustomer.email ? { email: normalizedEmail } : {}),
              updated_at: new Date(),
            },
          })
        ).id
      : (
          await tx.customers.create({
            data: {
              partner_id: partner.partner_id,
              name: data.customer_name,
              phone: canonicalPhone,
              email: normalizedEmail,
              address: data.shipping_address,
            },
          })
        ).id;

    const totals = calculateQuotationTotals(
      productIds.map((pid) => {
        const prod = productMap.get(pid)!;
        return {
          product_service_id: pid,
          description: prod.name,
          quantity: qtyByProductId.get(pid)!,
          unit_price: String(prod.price),
          discount_amount: '0.00',
          tax_rate: '0.00',
        };
      })
    );

    const invoiceNumber = await generateInvoiceNumber(tx);
    const trackingCode = await generateUniqueTrackingCode(tx);

    return tx.invoices.create({
      data: {
        invoice_number: invoiceNumber,
        tracking_code: trackingCode,
        quotation_id: null,
        order_id: null,
        customer_id: customerId,
        partner_id: partner.partner_id,
        invoice_date: invoiceDate,
        due_date: dueDate,
        status: 'UNPAID',
        subtotal: totals.formatted.subtotal,
        discount_amount: '0.00',
        tax_amount: '0.00',
        total_amount: totals.formatted.grand_total,
        shipping_address: data.shipping_address,
        invoice_items: {
          create: totals.calculatedItems.map((it) => ({
            product_service_id: it.product_service_id,
            description: it.description ?? null,
            quantity: it.quantity,
            unit_price: it.formatted.unit_price,
            discount_amount: '0.00',
            tax_rate: '0.00',
            tax_amount: '0.00',
            subtotal: it.formatted.subtotal,
            total_amount: it.formatted.total_amount,
          })),
        },
      },
      include: INVOICE_INCLUDE,
    });
  });

  const serialized = serializeInvoiceRecord(created);
  return {
    ...serialized,
    track_url: buildM5TrackUrl(created.tracking_code, process.env.M5_TRACK_URL ?? process.env.NEXT_PUBLIC_M5_TRACK_URL ?? ''),
  };
}
