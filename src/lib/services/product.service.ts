import { prisma } from '../prisma';
import {
  createProductSchema,
  updateProductSchema,
  ProductValidationError,
  DuplicateSkuError,
  ProductNotFoundError,
  ProductHasTransactionsError,
  ProductUnprocessableError,
  ProductBulkImportError,
  formatZodError,
  normalizeProductType,
  withAutoServiceSku,
  type CreateProductInput,
  type UpdateProductInput,
  type GetProductsQuery,
  type BulkImportFailedRow,
  type BulkImportResult,
} from './product.schema';
import {
  resolvePartnerForProductWrite,
  assertProductTypeMatchesPartner,
  createProductsBulk,
} from './product-bulk.service';

export {
  createProductSchema,
  updateProductSchema,
  ProductValidationError,
  DuplicateSkuError,
  ProductNotFoundError,
  ProductHasTransactionsError,
  ProductUnprocessableError,
  ProductBulkImportError,
  formatZodError,
  normalizeProductType,
  createProductsBulk,
  type CreateProductInput,
  type UpdateProductInput,
  type GetProductsQuery,
  type BulkImportFailedRow,
  type BulkImportResult,
};

const TAX_RATE_SELECT = {
  select: {
    id: true,
    name: true,
    rate: true,
  },
} as const;

export async function getProducts(query: GetProductsQuery = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;
  const search = query.search?.trim();

  const where: Record<string, unknown> = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' as const } },
      { sku: { contains: search, mode: 'insensitive' as const } },
      { description: { contains: search, mode: 'insensitive' as const } },
    ];
  }

  if (query.type) {
    where.type = normalizeProductType(query.type);
  }

  if (query.is_active !== undefined) {
    where.is_active = query.is_active === true || query.is_active === 'true';
  }

  if (query.partner_id) {
    where.partner_id = query.partner_id;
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
  const parsed = createProductSchema.safeParse(withAutoServiceSku(rawInput));
  if (!parsed.success) {
    throw new ProductValidationError('Data produk/jasa tidak valid.', formatZodError(parsed.error));
  }

  const data = parsed.data;
  const isAdmin = Boolean(options.isAdmin);
  const partnerProfile = await resolvePartnerForProductWrite(data.partner_id, {
    authPartnerId,
    isAdmin,
  });
  assertProductTypeMatchesPartner(data.type, partnerProfile.tipe_usaha, isAdmin || Boolean(authPartnerId));

  const existingSku = await prisma.products_services.findUnique({
    where: { sku: data.sku },
  });
  if (existingSku) {
    throw new DuplicateSkuError(data.sku);
  }

  if (data.tax_rate_id) {
    const taxRate = await prisma.tax_rates.findUnique({
      where: { id: data.tax_rate_id },
    });
    if (!taxRate) {
      throw new ProductValidationError('Data pajak tidak valid.', {
        tax_rate_id: `Tarif pajak dengan ID '${data.tax_rate_id}' tidak ditemukan.`,
      });
    }
  }

  return prisma.products_services.create({
    data: {
      sku: data.sku,
      name: data.name,
      description: data.description ?? null,
      type: data.type,
      unit: data.unit ?? 'pcs',
      stock: data.type === 'SERVICE' ? 0 : (data.stock ?? 0),
      price: data.price,
      partner_id: partnerProfile.partner_id,
      tax_rate_id: data.tax_rate_id ?? null,
      is_active: data.is_active ?? true,
    },
    include: { tax_rates: TAX_RATE_SELECT },
  });
}

export async function updateProduct(id: string, rawInput: unknown) {
  const existing = await getProductById(id);

  const parsed = updateProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ProductValidationError('Data pembaruan produk/jasa tidak valid.', formatZodError(parsed.error));
  }

  const data = parsed.data;

  // BR-02: tipe item mengikuti tipe_usaha partner dan terkunci saat edit
  if (data.type && data.type !== existing.type) {
    throw new ProductUnprocessableError(
      'Tipe item katalog tidak dapat diubah setelah dibuat karena mengikuti tipe usaha partner.',
      { type: `Item bertipe ${existing.type} tidak dapat diubah menjadi ${data.type}.` }
    );
  }

  if (data.sku) {
    const existingSku = await prisma.products_services.findUnique({
      where: { sku: data.sku },
    });
    if (existingSku && existingSku.id !== id) {
      throw new DuplicateSkuError(data.sku);
    }
  }

  if (data.tax_rate_id) {
    const taxRate = await prisma.tax_rates.findUnique({
      where: { id: data.tax_rate_id },
    });
    if (!taxRate) {
      throw new ProductValidationError('Data pajak tidak valid.', {
        tax_rate_id: `Tarif pajak dengan ID '${data.tax_rate_id}' tidak ditemukan.`,
      });
    }
  }

  const nextStock =
    existing.type === 'SERVICE'
      ? 0
      : data.stock !== undefined
      ? data.stock
      : undefined;

  // partner_id dan type tidak pernah ditulis ulang saat update
  return prisma.products_services.update({
    where: { id },
    data: {
      ...(data.sku && { sku: data.sku }),
      ...(data.name && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.unit && { unit: data.unit }),
      ...(nextStock !== undefined && { stock: nextStock }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.tax_rate_id !== undefined && { tax_rate_id: data.tax_rate_id }),
      ...(data.is_active !== undefined && { is_active: data.is_active }),
      updated_at: new Date(),
    },
    include: { tax_rates: TAX_RATE_SELECT },
  });
}

export async function deleteProduct(id: string) {
  await getProductById(id);

  const [quotationItemsCount, invoiceItemsCount, orderItemsCount] = await Promise.all([
    prisma.quotation_items.count({ where: { product_service_id: id } }),
    prisma.invoice_items.count({ where: { product_service_id: id } }),
    prisma.order_items.count({ where: { product_service_id: id } }),
  ]);

  if (quotationItemsCount > 0 || invoiceItemsCount > 0 || orderItemsCount > 0) {
    throw new ProductHasTransactionsError(
      'Produk/jasa tidak dapat dihapus karena tercatat dalam riwayat transaksi penawaran, pesanan, atau tagihan.'
    );
  }

  return prisma.products_services.delete({
    where: { id },
  });
}
