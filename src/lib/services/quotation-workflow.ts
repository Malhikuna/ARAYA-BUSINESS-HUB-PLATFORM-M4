import { prisma } from '../prisma';
import { formatRupiah } from '../format';
import { formatTanggalIndo } from '../quotation-helpers';
import { calculateQuotationTotals } from './calculation.service';
import {
  InvalidQuotationStatusError,
  QuotationForbiddenError,
  QuotationNotFoundError,
  QuotationValidationError,
  UUID_REGEX,
  serializeQuotationFinancials,
  updateQuotationSchema,
  type QuotationStatus,
} from './quotation.schema';

const WORKFLOW_INCLUDE = {
  customers: true,
  service_requests: {
    select: { id: true, request_number: true, title: true, status: true },
  },
  invoices: {
    select: { id: true, invoice_number: true, status: true },
  },
  quotation_items: {
    include: {
      products_services: {
        select: { id: true, name: true, unit: true, type: true, price: true, is_active: true },
      },
    },
  },
} as const;

/**
 * Normalisasi nomor WhatsApp (08..., +62..., 62...) menjadi awalan 62 tanpa simbol non-digit.
 */
export function normalizeWhatsAppNumberTo62(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

/**
 * Susun tautan WhatsApp resmi https://wa.me/62... dengan ringkasan penawaran jasa yang rapi.
 */
export function buildWhatsAppQuotationUrl(params: {
  phone: string;
  customerName: string;
  quotationNumber: string;
  totalAmount: number | string;
  title?: string | null;
  validUntil?: Date | string | null;
}): string {
  const normalizedPhone = normalizeWhatsAppNumberTo62(params.phone);
  if (!normalizedPhone || normalizedPhone.length < 10) {
    throw new InvalidQuotationStatusError(
      'Nomor WhatsApp pelanggan tidak valid untuk membuat tautan Kirim ke WhatsApp.'
    );
  }

  const totalFormatted = formatRupiah(Number(params.totalAmount));
  const titleSegment = params.title?.trim() ? ` untuk *${params.title.trim()}*` : '';
  const validUntilIso =
    params.validUntil instanceof Date
      ? params.validUntil.toISOString().slice(0, 10)
      : typeof params.validUntil === 'string' && params.validUntil.trim()
      ? params.validUntil.trim().slice(0, 10)
      : '';
  const validUntilSegment = validUntilIso ? `, berlaku sampai ${formatTanggalIndo(validUntilIso)}` : '';

  const lines = [
    `Halo ${params.customerName},`,
    `Berikut penawaran *${params.quotationNumber}*${titleSegment} dengan total *${totalFormatted}*${validUntilSegment}.`,
    'Silakan tinjau PDF penawaran terlampir dan balas pesan ini jika Anda menyetujui penawaran agar kami dapat menerbitkan invoice.',
    'Terima kasih.',
  ];

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

async function findQuotationForWorkflow(id: string) {
  const isUuid = UUID_REGEX.test(id);
  const quotation = await prisma.quotations.findFirst({
    where: isUuid ? { OR: [{ id }, { quotation_number: id }] } : { quotation_number: id },
    include: WORKFLOW_INCLUDE,
  });
  if (!quotation) {
    throw new QuotationNotFoundError(id);
  }
  return quotation;
}

/**
 * Transisi draf -> terkirim, catat sent_at, dan hasilkan URL wa.me/62...
 */
export async function sendQuotationViaWhatsApp(id: string, partnerId?: string) {
  const quotation = await findQuotationForWorkflow(id);

  if (partnerId && quotation.partner_id !== partnerId) {
    throw new QuotationForbiddenError('Anda tidak memiliki akses mengirim penawaran partner lain.');
  }

  if (quotation.status !== 'draf' && quotation.status !== 'terkirim') {
    throw new InvalidQuotationStatusError(
      `Hanya penawaran berstatus 'draf' atau 'terkirim' yang dapat dikirim via WhatsApp. Status saat ini: '${quotation.status}'.`
    );
  }

  const whatsappUrl = buildWhatsAppQuotationUrl({
    phone: quotation.customers.phone,
    customerName: quotation.customers.name,
    quotationNumber: quotation.quotation_number,
    totalAmount: Number(quotation.total_amount),
    title:
      quotation.service_requests?.title ||
      quotation.quotation_items[0]?.products_services?.name ||
      null,
    validUntil: quotation.valid_until,
  });

  if (quotation.status === 'terkirim') {
    return {
      quotation: serializeQuotationFinancials(quotation),
      wa_url: whatsappUrl,
      whatsapp_url: whatsappUrl,
    };
  }

  const now = new Date();
  const updated = await prisma.quotations.update({
    where: { id: quotation.id },
    data: {
      status: 'terkirim',
      sent_at: now,
      updated_at: now,
    },
    include: WORKFLOW_INCLUDE,
  });

  return {
    quotation: serializeQuotationFinancials(updated),
    wa_url: whatsappUrl,
    whatsapp_url: whatsappUrl,
  };
}

/**
 * Partner Jasa pemilik mencatat persetujuan pelanggan (setelah konfirmasi via WhatsApp):
 * status 'terkirim' -> 'disetujui' + catat approved_at (PRD v4.2 / UC-06).
 */
export async function approveQuotationByPartner(id: string, partnerId: string) {
  const quotation = await findQuotationForWorkflow(id);

  if (quotation.partner_id !== partnerId) {
    throw new QuotationForbiddenError('Anda tidak memiliki akses menyetujui penawaran milik partner lain.');
  }

  if (quotation.status !== 'terkirim') {
    throw new InvalidQuotationStatusError(
      `Hanya penawaran berstatus 'terkirim' yang dapat ditandai disetujui. Status saat ini: '${quotation.status}'.`,
      'QUOTATION_NOT_SENT'
    );
  }

  const now = new Date();
  const updated = await prisma.quotations.update({
    where: { id: quotation.id },
    data: {
      status: 'disetujui',
      approved_at: now,
      updated_at: now,
    },
    include: WORKFLOW_INCLUDE,
  });

  return serializeQuotationFinancials(updated);
}

/**
 * Ubah penawaran oleh Partner Jasa pemilik (PRD v4.2):
 * - Boleh diubah saat status 'draf' atau 'terkirim' (terkirim otomatis kembali ke 'draf' + sent_at = null).
 * - Jika sudah 'disetujui', terkunci (422). Pajak selalu 0.
 */
export async function updateQuotation(
  id: string,
  rawInput: unknown,
  authPartnerId: string
) {
  const existing = await findQuotationForWorkflow(id);
  if (existing.partner_id !== authPartnerId) {
    throw new QuotationForbiddenError('Anda tidak memiliki akses mengubah penawaran partner lain.');
  }
  if (existing.status === 'disetujui') {
    throw new InvalidQuotationStatusError(
      'Penawaran yang sudah disetujui bersifat final dan tidak dapat diubah lagi.',
      'QUOTATION_LOCKED'
    );
  }

  const parsed = updateQuotationSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fields[issue.path.join('.') || 'root'] = issue.message;
    }
    throw new QuotationValidationError('Data belum lengkap atau tidak valid.', fields);
  }

  const data = parsed.data;
  const effectiveQuotationDate = data.quotation_date
    ? new Date(data.quotation_date)
    : existing.quotation_date;
  const effectiveValidUntil =
    data.valid_until !== undefined
      ? data.valid_until
        ? new Date(data.valid_until)
        : null
      : existing.valid_until;
  if (
    effectiveQuotationDate &&
    effectiveValidUntil &&
    effectiveValidUntil.getTime() < effectiveQuotationDate.getTime()
  ) {
    throw new QuotationValidationError('Data belum lengkap atau tidak valid.', {
      valid_until: 'Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.',
    });
  }

  const zeroTaxItems = data.items?.map((item) => ({ ...item, tax_rate: 0 }));
  if (zeroTaxItems) {
    const productIds = Array.from(new Set(zeroTaxItems.map((it) => it.product_service_id)));
    const existingProducts = await prisma.products_services.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, type: true, is_active: true, partner_id: true },
    });
    const productMap = new Map(existingProducts.map((p) => [p.id, p]));
    const missingIds = productIds.filter((pid) => !productMap.has(pid));
    if (missingIds.length > 0) {
      throw new QuotationValidationError('Produk atau jasa tidak ditemukan.', {
        product_service_id: `Item dengan ID '${missingIds.join(', ')}' tidak terdaftar di sistem.`,
      });
    }
    const invalidItems = existingProducts.filter(
      (p) => p.type !== 'SERVICE' || !p.is_active || p.partner_id !== authPartnerId
    );
    if (invalidItems.length > 0) {
      throw new QuotationValidationError(
        'Penawaran hanya dapat menggunakan item Jasa aktif milik Partner.',
        { items: `Item '${invalidItems.map((i) => i.name).join(', ')}' bukan Jasa aktif milik Partner.` }
      );
    }
  }

  const totals = zeroTaxItems ? calculateQuotationTotals(zeroTaxItems) : null;
  const shouldRevertToDraft = existing.status === 'terkirim';
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    if (totals) {
      await tx.quotation_items.deleteMany({ where: { quotation_id: existing.id } });
    }
    return tx.quotations.update({
      where: { id: existing.id },
      data: {
        ...(data.quotation_date ? { quotation_date: new Date(data.quotation_date) } : {}),
        ...(data.valid_until !== undefined
          ? { valid_until: data.valid_until ? new Date(data.valid_until) : null }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes ?? null } : {}),
        ...(shouldRevertToDraft ? { status: 'draf', sent_at: null } : {}),
        ...(totals
          ? {
              subtotal: totals.formatted.subtotal,
              discount_amount: totals.formatted.total_discount,
              tax_amount: '0.00',
              total_amount: totals.formatted.grand_total,
              quotation_items: {
                create: totals.calculatedItems.map((it) => ({
                  product_service_id: it.product_service_id,
                  description: it.description ?? null,
                  quantity: it.quantity,
                  unit_price: it.formatted.unit_price,
                  discount_amount: it.formatted.discount_amount,
                  tax_rate: '0.00',
                  subtotal: it.formatted.subtotal,
                  tax_amount: '0.00',
                  total_amount: it.formatted.total_amount,
                })),
              },
            }
          : {}),
        updated_at: now,
      },
      include: WORKFLOW_INCLUDE,
    });
  });

  return serializeQuotationFinancials(updated);
}

export async function updateQuotationStatus(id: string, newStatus: QuotationStatus) {
  const quotation = await findQuotationForWorkflow(id);
  if (quotation.status === 'disetujui' && newStatus !== 'disetujui') {
    throw new InvalidQuotationStatusError(
      "Penawaran yang sudah berstatus 'disetujui' bersifat final dan tidak dapat diubah lagi."
    );
  }

  const allowedTransitions: Record<string, QuotationStatus[]> = {
    draf: ['draf', 'terkirim'],
    terkirim: ['terkirim', 'draf', 'disetujui'],
    disetujui: ['disetujui'],
  };
  const allowedNext = allowedTransitions[quotation.status] || [];
  if (!allowedNext.includes(newStatus)) {
    throw new InvalidQuotationStatusError(
      `Transisi status tidak valid dari '${quotation.status}' ke '${newStatus}'.`
    );
  }

  const now = new Date();
  const updated = await prisma.quotations.update({
    where: { id: quotation.id },
    data: {
      status: newStatus,
      ...(newStatus === 'draf' ? { sent_at: null } : {}),
      ...(newStatus === 'terkirim' && !quotation.sent_at ? { sent_at: now } : {}),
      ...(newStatus === 'disetujui' && !quotation.approved_at ? { approved_at: now } : {}),
      updated_at: now,
    },
    include: WORKFLOW_INCLUDE,
  });
  return serializeQuotationFinancials(updated);
}
