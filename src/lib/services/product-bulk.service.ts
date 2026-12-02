import { prisma } from '../prisma';
import type { PartnerBusinessType } from '../integrations/m3-partner.client';
import {
  getPartnerProfileById,
  SEEDED_PARTNER_JASA_ID,
} from './partner-profile.service';
import {
  createProductSchema,
  ProductValidationError,
  ProductUnprocessableError,
  ProductBulkImportError,
  formatZodError,
  withAutoServiceSku,
  type CreateProductInput,
  type BulkImportFailedRow,
  type BulkImportResult,
} from './product.schema';

export interface ProductWriteAuthOptions {
  authPartnerId?: string;
  isAdmin?: boolean;
  defaultPartnerId?: string;
}

export interface ResolvedWritePartner {
  partner_id: string;
  tipe_usaha: PartnerBusinessType;
  is_verified: boolean;
}

/**
 * Resolusi & validasi partner pemilik pada write katalog:
 * - Partner JWT -> terikat pada partner_id JWT.
 * - Administrator Penjualan -> partner_id wajib, terdaftar, dan terverifikasi (HTTP 422).
 * - Mode legacy unauthenticated (unit test lokal) -> fallback partner jasa seed.
 */
export async function resolvePartnerForProductWrite(
  payloadPartnerId: string | undefined,
  options: ProductWriteAuthOptions = {}
): Promise<ResolvedWritePartner> {
  if (options.authPartnerId) {
    const profile = await getPartnerProfileById(options.authPartnerId);
    if (!profile) {
      throw new ProductValidationError('Partner tidak terdaftar.', {
        partner_id: `Partner dengan ID '${options.authPartnerId}' tidak ditemukan di partner_profiles.`,
      });
    }
    return profile;
  }

  if (options.isAdmin) {
    const targetId = payloadPartnerId?.trim() || options.defaultPartnerId?.trim();
    if (!targetId) {
      throw new ProductUnprocessableError(
        'Partner pemilik wajib dipilih oleh Administrator Penjualan.',
        { partner_id: 'Field partner_id wajib diisi untuk Administrator Penjualan.' }
      );
    }
    const profile = await getPartnerProfileById(targetId);
    if (!profile) {
      throw new ProductUnprocessableError('Partner pemilik tidak ditemukan.', {
        partner_id: `Partner dengan ID '${targetId}' tidak terdaftar di partner_profiles.`,
      });
    }
    if (!profile.is_verified) {
      throw new ProductUnprocessableError('Partner pemilik belum terverifikasi.', {
        partner_id: 'Hanya partner berstatus terverifikasi yang dapat dikaitkan ke katalog.',
      });
    }
    return profile;
  }

  const fallbackId = payloadPartnerId?.trim() || options.defaultPartnerId?.trim() || SEEDED_PARTNER_JASA_ID;
  const profile = await getPartnerProfileById(fallbackId);
  if (!profile) {
    throw new ProductValidationError('Partner tidak terdaftar.', {
      partner_id: `Partner dengan ID '${fallbackId}' tidak ditemukan di partner_profiles.`,
    });
  }
  return profile;
}

/**
 * Aturan BR-02: tipe item katalog wajib mengikuti tipe_usaha partner pemilik.
 */
export function assertProductTypeMatchesPartner(
  itemType: string,
  tipeUsaha: PartnerBusinessType,
  enforceStrict: boolean
): void {
  if (!enforceStrict) return;
  const expectedType = tipeUsaha === 'jasa' ? 'SERVICE' : 'PRODUCT';
  if (itemType !== expectedType) {
    throw new ProductUnprocessableError(
      `Tipe item '${itemType}' tidak sesuai dengan tipe usaha partner (${tipeUsaha}).`,
      { type: `Partner ${tipeUsaha} hanya dapat memiliki item bertipe ${expectedType}.` }
    );
  }
}

interface CandidateBulkRow {
  row: number;
  data: CreateProductInput;
  partnerId: string;
}

/**
 * Impor CSV parsial (PRD v4.2 / BR-04):
 * - Baris valid disimpan dalam 1 prisma.$transaction.
 * - Baris gagal (field tidak valid, tipe tidak sesuai partner, SKU duplikat) dilewati dan dilaporkan.
 * - Bila 0 baris valid -> lempar ProductBulkImportError (HTTP 422).
 */
export async function createProductsBulk(
  items: unknown[],
  authPartnerId?: string,
  options: Omit<ProductWriteAuthOptions, 'authPartnerId'> = {}
): Promise<BulkImportResult> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ProductValidationError('Daftar produk/jasa wajib diisi.', {
      items: 'Daftar item tidak boleh kosong.',
    });
  }

  const isAdmin = Boolean(options.isAdmin);
  const enforceTypeMatch = isAdmin || Boolean(authPartnerId);
  const partnerCache = new Map<string, ResolvedWritePartner | Error>();
  const failed: BulkImportFailedRow[] = [];
  const candidates: CandidateBulkRow[] = [];
  const seenSkus = new Set<string>();

  const resolvePartnerCached = async (rawPartnerId?: string): Promise<ResolvedWritePartner> => {
    const cacheKey = `${authPartnerId ?? ''}|${isAdmin ? '1' : '0'}|${rawPartnerId ?? ''}|${options.defaultPartnerId ?? ''}`;
    const cached = partnerCache.get(cacheKey);
    if (cached) {
      if (cached instanceof Error) throw cached;
      return cached;
    }
    try {
      const resolved = await resolvePartnerForProductWrite(rawPartnerId, {
        authPartnerId,
        isAdmin,
        defaultPartnerId: options.defaultPartnerId,
      });
      partnerCache.set(cacheKey, resolved);
      return resolved;
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error('Partner tidak valid.');
      partnerCache.set(cacheKey, errorObj);
      throw errorObj;
    }
  };

  for (let i = 0; i < items.length; i++) {
    const rowNumber = i + 1;
    const rawItem = items[i];
    const obj = rawItem && typeof rawItem === 'object' ? (rawItem as Record<string, unknown>) : {};
    const rawName = typeof obj.name === 'string' ? obj.name.trim() : undefined;
    const rawSku = typeof obj.sku === 'string' ? obj.sku.trim().toUpperCase() : undefined;
    const rawPartnerId = typeof obj.partner_id === 'string' ? obj.partner_id.trim() : undefined;

    let partnerProfile: ResolvedWritePartner;
    try {
      partnerProfile = await resolvePartnerCached(rawPartnerId);
    } catch (err) {
      failed.push({
        row: rowNumber,
        name: rawName,
        sku: rawSku,
        reason: err instanceof Error ? err.message : 'Partner pemilik tidak valid.',
      });
      continue;
    }

    const parsed = createProductSchema.safeParse(withAutoServiceSku(rawItem));
    if (!parsed.success) {
      const formatted = formatZodError(parsed.error);
      failed.push({
        row: rowNumber,
        name: rawName,
        sku: rawSku,
        reason: Object.values(formatted)[0] || 'Format data baris tidak valid.',
      });
      continue;
    }

    try {
      assertProductTypeMatchesPartner(parsed.data.type, partnerProfile.tipe_usaha, enforceTypeMatch);
    } catch (err) {
      failed.push({
        row: rowNumber,
        name: parsed.data.name,
        sku: parsed.data.sku,
        reason: err instanceof Error ? err.message : 'Tipe item tidak sesuai dengan tipe usaha partner.',
      });
      continue;
    }

    if (seenSkus.has(parsed.data.sku)) {
      failed.push({
        row: rowNumber,
        name: parsed.data.name,
        sku: parsed.data.sku,
        reason: `Duplikat SKU '${parsed.data.sku}' dalam berkas impor.`,
      });
      continue;
    }

    seenSkus.add(parsed.data.sku);
    candidates.push({
      row: rowNumber,
      data: parsed.data,
      partnerId: partnerProfile.partner_id,
    });
  }

  const validRows: CandidateBulkRow[] = [];
  if (candidates.length > 0) {
    const existingProducts = await prisma.products_services.findMany({
      where: { sku: { in: candidates.map((c) => c.data.sku) } },
      select: { sku: true },
    });
    const existingSkuSet = new Set(existingProducts.map((p) => p.sku));

    for (const candidate of candidates) {
      if (existingSkuSet.has(candidate.data.sku)) {
        failed.push({
          row: candidate.row,
          name: candidate.data.name,
          sku: candidate.data.sku,
          reason: `Produk atau jasa dengan SKU '${candidate.data.sku}' sudah terdaftar.`,
        });
      } else {
        validRows.push(candidate);
      }
    }
  }

  failed.sort((a, b) => a.row - b.row);

  if (validRows.length === 0) {
    const firstReason = failed[0]?.reason || 'Tidak ada baris valid yang dapat diimpor.';
    throw new ProductBulkImportError(
      `Impor gagal: 0 baris valid (${failed.length} baris ditolak). ${firstReason}`,
      failed
    );
  }

  const created = await prisma.$transaction(
    validRows.map(({ data, partnerId }) =>
      prisma.products_services.create({
        data: {
          sku: data.sku,
          name: data.name,
          description: data.description ?? null,
          type: data.type,
          unit: data.unit ?? 'pcs',
          stock: data.type === 'SERVICE' ? 0 : (data.stock ?? 0),
          price: data.price,
          partner_id: partnerId,
          tax_rate_id: data.tax_rate_id ?? null,
          is_active: data.is_active ?? true,
        },
      })
    )
  );

  return {
    inserted: created.length,
    total_inserted: created.length,
    items: created,
    failed,
  };
}
