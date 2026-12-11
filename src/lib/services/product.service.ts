import { prisma } from '../prisma';
import {
  createProductSchema,
  updateProductSchema,
  ProductValidationError,
  DuplicateSkuError,
  ProductNotFoundError,
  ProductHasTransactionsError,
  ProductUnprocessableError,
  formatZodError,
  normalizeProductType,
  generateAutoSku,
  type CreateProductInput,
  type UpdateProductInput,
  type GetProductsQuery,
} from './product.schema';
import {
  resolvePartnerForProductWrite,
  assertProductTypeMatchesPartner,
} from './product-partner-guard';

export {
  createProductSchema,
  updateProductSchema,
  ProductValidationError,
  DuplicateSkuError,
  ProductNotFoundError,
  ProductHasTransactionsError,
  ProductUnprocessableError,
  formatZodError,
  normalizeProductType,
  generateAutoSku,
  type CreateProductInput,
  type UpdateProductInput,
  type GetProductsQuery,
};

const TAX_RATE_SELECT = {
  select: {
    id: true,
    name: true,
    rate: true,
  },
} as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AUTO_SKU_RETRIES = 10;

async function allocateUniqueAutoSku(type: 'PRODUCT' | 'SERVICE'): Promise<string> {
  for (let attempt = 0; attempt < MAX_AUTO_SKU_RETRIES; attempt++) {
    const candidate = generateAutoSku(type);
    const existing = await prisma.products_services.findUnique({ where: { sku: candidate } });
    if (!existing) return candidate;
  }
  throw new DuplicateSkuError(generateAutoSku(type));
}

export async function getProducts(query: GetProductsQuery = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;
  const search = query.search?.trim();

  const normalizedType = query.type ? normalizeProductType(query.type) : undefined;

  if (query.partner_id && !UUID_REGEX.test(query.partner_id)) {
    return {
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const where: Record<string, unknown> = {};

  if (search) {
    // TB-06: SKU jasa disembunyikan di UI sehingga pencarian SKU hanya berlaku untuk tipe PRODUCT
    where.OR = [
      { name: { contains: search, mode: 'insensitive' as const } },
      ...(normalizedType === 'SERVICE'
        ? []
        : [{ AND: [{ type: 'PRODUCT' }, { sku: { contains: search, mode: 'insensitive' as const } }] }]),
      { description: { contains: search, mode: 'insensitive' as const } },
    ];
  }

  if (normalizedType) {
    where.type = normalizedType;
  }

  if (query.is_active !== undefined) {
    where.is_active = query.is_active === true || query.is_active === 'true';
  }

  if (query.partner_id) {
    where.partner_id = query.partner_id.toLowerCase();
  }

  const [items, total] = await Promise.all([
    prisma.products_services.findMany({
      where,
      skip,
      take: limit,
      include: { tax_rates: TAX_RATE_SELECT },
      orderBy: [{ is_active: 'desc' }, { created_at: 'desc' }],
    }),
    prisma.products_services.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getProductById(id: string) {
  if (!UUID_REGEX.test(id)) {
    throw new ProductNotFoundError(id);
  }
  const product = await prisma.products_services.findUnique({
    where: { id },
    include: { tax_rates: TAX_RATE_SELECT },
  });

  if (!product) {
    throw new ProductNotFoundError(id);
  }

  return product;
}

export async function createProduct(
  rawInput: unknown,
  authPartnerId?: string,
  options: { isAdmin?: boolean } = {}
) {
  const normalizedRaw =
    rawInput && typeof rawInput === 'object' && typeof (rawInput as Record<string, unknown>).sku === 'string' && !(rawInput as Record<string, unknown>).sku?.toString().trim()
      ? { ...(rawInput as Record<string, unknown>), sku: undefined }
      : rawInput;

  const parsed = createProductSchema.safeParse(normalizedRaw);
  if (!parsed.success) {
    throw new ProductValidationError('Data belum lengkap atau tidak valid.', formatZodError(parsed.error));
  }

  const data = parsed.data;
  const isAdmin = Boolean(options.isAdmin);
  const partnerProfile = await resolvePartnerForProductWrite(data.partner_id, {
    authPartnerId,
    isAdmin,
  });

  // BR-02: bila type tidak dikirim, otomatis mewarisi tipe_usaha partner pemilik
  const resolvedType: 'PRODUCT' | 'SERVICE' =
    (data.type as 'PRODUCT' | 'SERVICE' | undefined) ??
    (partnerProfile.tipe_usaha === 'jasa' ? 'SERVICE' : 'PRODUCT');

  assertProductTypeMatchesPartner(resolvedType, partnerProfile.tipe_usaha, isAdmin || Boolean(authPartnerId));

  let resolvedSku: string;
  if (data.sku) {
    const existingSku = await prisma.products_services.findUnique({ where: { sku: data.sku } });
    if (existingSku) {
      throw new DuplicateSkuError(data.sku);
    }
    resolvedSku = data.sku;
  } else {
    resolvedSku = await allocateUniqueAutoSku(resolvedType);
  }

  // PRD Bab 4.2 #1: PPN di luar lingkup rilis ini sehingga tax_rate_id selalu NULL
  return prisma.products_services.create({
    data: {
      sku: resolvedSku,
      name: data.name,
      description: data.description ?? null,
      type: resolvedType,
      unit: data.unit ?? 'pcs',
      stock: resolvedType === 'SERVICE' ? 0 : (data.stock ?? 0),
      price: data.price,
      partner_id: partnerProfile.partner_id,
      tax_rate_id: null,
      is_active: data.is_active ?? true,
    },
    include: { tax_rates: TAX_RATE_SELECT },
  });
}

export async function updateProduct(id: string, rawInput: unknown) {
  const existing = await getProductById(id);

  // PRD v4.2 Bab 4.2 #1 & Bab 6.2: abaikan partner_id & sku saat update (read-only)
  const sanitizedInput =
    rawInput && typeof rawInput === 'object'
      ? Object.fromEntries(
          Object.entries(rawInput as Record<string, unknown>).filter(
            ([key]) => key !== 'partner_id' && key !== 'sku'
          )
        )
      : rawInput;

  const parsed = updateProductSchema.safeParse(sanitizedInput);
  if (!parsed.success) {
    throw new ProductValidationError('Data belum lengkap atau tidak valid.', formatZodError(parsed.error));
  }

  const data = parsed.data;

  // BR-02: tipe item mengikuti tipe_usaha partner dan terkunci saat edit
  if (data.type && data.type !== existing.type) {
    throw new ProductUnprocessableError(
      'Tipe item katalog tidak dapat diubah setelah dibuat karena mengikuti tipe usaha partner.',
      { type: `Item bertipe ${existing.type} tidak dapat diubah menjadi ${data.type}.` }
    );
  }

  const nextStock =
    existing.type === 'SERVICE'
      ? 0
      : data.stock !== undefined
      ? data.stock
      : undefined;

  // sku, partner_id, type, dan tax_rate_id tidak pernah ditulis ulang saat update
  return prisma.products_services.update({
    where: { id },
    data: {
      ...(data.name && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.unit && { unit: data.unit }),
      ...(nextStock !== undefined && { stock: nextStock }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.is_active !== undefined && { is_active: data.is_active }),
      updated_at: new Date(),
    },
    include: { tax_rates: TAX_RATE_SELECT },
  });
}

export async function deleteProduct(id: string) {
  await getProductById(id);

  const [quotationItemsCount, invoiceItemsCount, orderItemsCount, serviceRequestsCount] = await Promise.all([
    prisma.quotation_items.count({ where: { product_service_id: id } }),
    prisma.invoice_items.count({ where: { product_service_id: id } }),
    prisma.order_items.count({ where: { product_service_id: id } }),
    prisma.service_requests.count({ where: { product_service_id: id } }),
  ]);

  if (quotationItemsCount > 0 || invoiceItemsCount > 0 || orderItemsCount > 0 || serviceRequestsCount > 0) {
    throw new ProductHasTransactionsError(
      'Produk/jasa tidak dapat dihapus karena tercatat dalam riwayat permintaan, penawaran, pesanan, atau tagihan.'
    );
  }

  return prisma.products_services.delete({
    where: { id },
  });
}
