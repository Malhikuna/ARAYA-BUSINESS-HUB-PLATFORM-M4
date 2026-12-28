import {
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
  OrderRecord,
  OrderTimelineEntry,
} from "@/types/invoice-order";
import {
  computeDefaultInvoiceDueDate,
  normalizeOrderStatus,
} from "@/lib/invoice-order-helpers";

/** Mengurai angka/string desimal ke satuan minor BigInt (skala 100) tanpa float JS. */
function parseToCents(val: unknown): bigint | null {
  if (typeof val === "bigint") return val * BigInt(100);
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return null;
    val = val.toFixed(2);
  }
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return null;
  const neg = trimmed.startsWith("-");
  const unsigned = neg ? trimmed.slice(1) : trimmed;
  const [intPart, fracRaw = ""] = unsigned.split(".");
  const padded = (fracRaw + "000").slice(0, 3);
  let cents = BigInt(intPart) * BigInt(100) + BigInt(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) cents += BigInt(1);
  return neg ? -cents : cents;
}

function formatCents(cents: bigint): string {
  const neg = cents < BigInt(0);
  const abs = neg ? -cents : cents;
  const intPart = abs / BigInt(100);
  const fracPart = String(abs % BigInt(100)).padStart(2, "0");
  return `${neg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

function centsToSafeNumber(cents: bigint): number {
  return Number(formatCents(cents));
}

function toSafeQuantity(val: unknown, fallback = 1): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (typeof val === "string") {
    const parsed = Number(val.trim());
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function toSafeString(val: unknown, fallback = ""): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  return fallback;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function mapRawLineItems(rawItems: unknown): InvoiceLineItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems.map((entry, idx) => {
    const row = asRecord(entry) || {};
    const product = asRecord(row.products_services);
    const qty = toSafeQuantity(row.quantity, 1);
    const unitPriceCents = parseToCents(row.unit_price) ?? BigInt(0);
    const fallbackSubCents = BigInt(Math.round(qty)) * unitPriceCents;
    const subtotalCents = parseToCents(row.subtotal) ?? fallbackSubCents;
    const rawDesc = toSafeString(row.description).trim();
    const name =
      toSafeString(row.name) ||
      (rawDesc ? rawDesc.split(" — ")[0] : "") ||
      toSafeString(product?.name) ||
      `Item ${idx + 1}`;
    const hasDashSplit = rawDesc.includes(" — ");
    const description = hasDashSplit
      ? rawDesc.split(" — ").slice(1).join(" — ") || undefined
      : rawDesc && rawDesc.toLowerCase() !== name.trim().toLowerCase()
      ? rawDesc
      : undefined;
    return {
      id: toSafeString(row.id, `LINE-${idx + 1}`),
      name,
      description,
      quantity: qty,
      unit: toSafeString(row.unit) || toSafeString(product?.unit) || "Unit",
      unit_price: centsToSafeNumber(unitPriceCents),
      unit_price_decimal: formatCents(unitPriceCents),
      subtotal: centsToSafeNumber(subtotalCents),
      subtotal_decimal: formatCents(subtotalCents),
    };
  });
}

function normalizeRawInvoiceStatus(raw: unknown): InvoiceStatus {
  const lower = toSafeString(raw).trim().toLowerCase();
  if (lower === "paid" || lower === "lunas") return "lunas";
  return "belum_lunas";
}

function sumItemCents(items: InvoiceLineItem[]): bigint {
  return items.reduce(
    (sum, item) => sum + (parseToCents(item.subtotal_decimal ?? item.subtotal) ?? BigInt(0)),
    BigInt(0)
  );
}

/**
 * Mapper defensif respons API Invoice backend (Prisma Decimal string + relasi nested) ke `InvoiceRecord`.
 */
export function mapApiInvoiceRowToRecord(rawRow: unknown): InvoiceRecord {
  const row = asRecord(rawRow) || {};
  const customer = asRecord(row.customers) || asRecord(row.customer);
  const partner = asRecord(row.partners) || asRecord(row.partner);
  const order = asRecord(row.orders) || asRecord(row.order);
  const quotation = asRecord(row.quotations) || asRecord(row.quotation);

  const items = mapRawLineItems(row.items ?? row.invoice_items ?? row.quotation_items);
  const subtotalCents = parseToCents(row.subtotal) ?? sumItemCents(items);
  const discountCents = parseToCents(row.discount_amount) ?? BigInt(0);
  const taxCents = parseToCents(row.tax_amount) ?? BigInt(0);
  const fallbackTotal =
    subtotalCents - discountCents + taxCents > BigInt(0)
      ? subtotalCents - discountCents + taxCents
      : BigInt(0);
  const totalCents = parseToCents(row.total_amount) ?? fallbackTotal;
  const taxRate = toSafeQuantity(row.tax_rate, 0);

  const nowIso = new Date().toISOString();
  const invoiceDate = toSafeString(row.invoice_date || row.created_at, nowIso).split("T")[0];
  const dueDate = toSafeString(
    row.due_date,
    computeDefaultInvoiceDueDate(invoiceDate)
  ).split("T")[0];
  const invNumber = toSafeString(row.invoice_number, toSafeString(row.id, "INV-UNKNOWN"));

  return {
    id: toSafeString(row.id, invNumber),
    invoice_number: invNumber,
    tracking_code: toSafeString(row.tracking_code) || undefined,
    order_id: toSafeString(row.order_id || order?.id) || undefined,
    order_number: toSafeString(row.order_number || order?.order_number) || undefined,
    quotation_id: toSafeString(row.quotation_id || quotation?.id) || undefined,
    quotation_number: toSafeString(row.quotation_number || quotation?.quotation_number) || undefined,
    customer_id: toSafeString(row.customer_id || customer?.id),
    customer_name: toSafeString(row.customer_name || customer?.name, "Pelanggan"),
    customer_email: toSafeString(row.customer_email || customer?.email) || undefined,
    customer_phone: toSafeString(row.customer_phone || customer?.phone) || undefined,
    partner_id: toSafeString(row.partner_id || partner?.id),
    partner_name: toSafeString(row.partner_name || partner?.nama_usaha || partner?.name, "Partner Araya"),
    partner_category: toSafeString(row.partner_category || partner?.category, "Layanan & Produk"),
    title:
      toSafeString(row.title) ||
      toSafeString(quotation?.notes) ||
      items[0]?.name ||
      `Tagihan ${invNumber}`,
    notes: toSafeString(row.notes || quotation?.notes) || undefined,
    invoice_date: invoiceDate,
    due_date: dueDate,
    status: normalizeRawInvoiceStatus(row.status),
    subtotal: centsToSafeNumber(subtotalCents),
    subtotal_decimal: formatCents(subtotalCents),
    discount_amount: centsToSafeNumber(discountCents),
    discount_decimal: formatCents(discountCents),
    tax_rate: taxRate,
    tax_amount: centsToSafeNumber(taxCents),
    total_amount: centsToSafeNumber(totalCents),
    total_decimal: formatCents(totalCents),
    paid_at: toSafeString(row.paid_at) || undefined,
    payment_method: toSafeString(row.payment_method) || undefined,
    snap_token: toSafeString(row.snap_token) || undefined,
    items,
    created_at: toSafeString(row.created_at, nowIso),
    updated_at: toSafeString(row.updated_at || row.created_at, nowIso),
  };
}

/**
 * Mapper defensif respons API Order backend (Prisma Decimal string + relasi nested) ke `OrderRecord`.
 */
export function mapApiOrderRowToRecord(rawRow: unknown): OrderRecord {
  const row = asRecord(rawRow) || {};
  const customer = asRecord(row.customers) || asRecord(row.customer);
  const partner = asRecord(row.partners) || asRecord(row.partner);
  const invoice = asRecord(row.invoices) || asRecord(row.invoice);
  const quotation = asRecord(row.quotations) || asRecord(row.quotation);

  const items = mapRawLineItems(row.items ?? row.order_items ?? invoice?.invoice_items);
  const subtotalCents = parseToCents(row.subtotal ?? invoice?.subtotal) ?? sumItemCents(items);
  const discountCents = parseToCents(row.discount_amount ?? invoice?.discount_amount) ?? BigInt(0);
  const fallbackTotal =
    subtotalCents - discountCents > BigInt(0) ? subtotalCents - discountCents : BigInt(0);
  const totalCents = parseToCents(row.total_amount ?? invoice?.total_amount) ?? fallbackTotal;

  const status = normalizeOrderStatus(toSafeString(row.status, "baru"));
  const nowIso = new Date().toISOString();
  const createdAt = toSafeString(row.created_at, nowIso);
  const statusUpdatedAt = toSafeString(row.status_updated_at || row.updated_at || row.created_at, createdAt);
  const orderNumber = toSafeString(row.order_number, toSafeString(row.id, "ORD-UNKNOWN"));
  const partnerName = toSafeString(row.partner_name || partner?.nama_usaha || partner?.name, "Partner Araya");

  const rawTimeline = Array.isArray(row.timeline) ? row.timeline : [];
  const timeline: OrderTimelineEntry[] =
    rawTimeline.length > 0
      ? rawTimeline.map((entry, idx) => {
          const item = asRecord(entry) || {};
          return {
            id: toSafeString(item.id, `TL-${idx + 1}`),
            status: normalizeOrderStatus(toSafeString(item.status, status)),
            title: toSafeString(item.title, "Pembaruan status pesanan"),
            description: toSafeString(item.description),
            actor_label: toSafeString(item.actor_label, "Sistem"),
            timestamp: toSafeString(item.timestamp, statusUpdatedAt),
          };
        })
      : [
          {
            id: `TL-${orderNumber}`,
            status,
            title:
              status === "selesai"
                ? "Pesanan selesai"
                : status === "diproses"
                ? "Pesanan sedang diproses"
                : "Pesanan dibuat",
            description: `Status terkini pesanan ${orderNumber}.`,
            actor_label: partnerName,
            timestamp: statusUpdatedAt,
          },
        ];

  return {
    id: toSafeString(row.id, orderNumber),
    order_number: orderNumber,
    tracking_code: toSafeString(row.tracking_code || invoice?.tracking_code) || undefined,
    invoice_id: toSafeString(row.invoice_id || invoice?.id),
    invoice_number: toSafeString(row.invoice_number || invoice?.invoice_number, "-"),
    invoice_status: normalizeRawInvoiceStatus(row.invoice_status ?? invoice?.status),
    invoice_paid_at: toSafeString(row.invoice_paid_at || invoice?.paid_at) || undefined,
    quotation_number: toSafeString(row.quotation_number || quotation?.quotation_number) || undefined,
    customer_id: toSafeString(row.customer_id || customer?.id),
    customer_name: toSafeString(row.customer_name || customer?.name, "Pelanggan"),
    customer_phone: toSafeString(row.customer_phone || customer?.phone) || undefined,
    partner_id: toSafeString(row.partner_id || partner?.id),
    partner_name: partnerName,
    partner_category: toSafeString(row.partner_category || partner?.category, "Layanan & Produk"),
    title: toSafeString(row.title) || items[0]?.name || `Pesanan ${orderNumber}`,
    notes: toSafeString(row.notes) || undefined,
    status,
    subtotal: centsToSafeNumber(subtotalCents),
    subtotal_decimal: formatCents(subtotalCents),
    discount_amount: centsToSafeNumber(discountCents),
    discount_decimal: formatCents(discountCents),
    total_amount: centsToSafeNumber(totalCents),
    total_decimal: formatCents(totalCents),
    items,
    created_at: createdAt,
    status_updated_at: statusUpdatedAt,
    timeline,
  };
}
