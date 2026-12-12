import type { PartnerBusinessType } from '../integrations/m3-partner.client';
import {
  getPartnerProfileById,
  SEEDED_PARTNER_JASA_ID,
} from './partner-profile.service';
import {
  ProductValidationError,
  ProductUnprocessableError,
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
