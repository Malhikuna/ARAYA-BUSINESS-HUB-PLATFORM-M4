import { isPartnerRole } from './partner-guard';
import type { AuthUser } from './types';
import {
  PartnerForbiddenError,
  resolveAndVerifyPartnerProfile,
  resolveDbUuid,
  type ResolvedPartnerProfile,
  type ResolvePartnerOptions,
} from '../services/partner-profile.service';
import type { PartnerBusinessType } from '../integrations/m3-partner.client';

export interface AuthMePayload {
  user_id: string;
  name: string | null;
  role: string;
  division: string | null;
  partner_id: string | null;
  tipe_usaha: PartnerBusinessType | null;
  is_verified: boolean | null;
  unit_usaha_id: number | null;
  is_super_admin: boolean;
  email: string | null;
  permissions: string[];
}

export interface BuildAuthMeOptions {
  bearerToken?: string;
  resolvePartner?: (
    user: AuthUser,
    options?: ResolvePartnerOptions
  ) => Promise<ResolvedPartnerProfile>;
}

/**
 * Menyusun payload GET /api/m4/v1/auth/me.
 * Untuk role `partner`, profil M3/lokal di-resolve agar FE menerima `partner_id` (UUID DB),
 * `tipe_usaha` ('jasa' | 'produk'), dan `is_verified` secara akurat.
 */
export async function buildAuthMePayload(
  user: AuthUser,
  options: BuildAuthMeOptions = {}
): Promise<AuthMePayload> {
  let partnerId: string | null = user.partnerId ?? null;
  let tipeUsaha: PartnerBusinessType | null = null;
  let isVerified: boolean | null = null;

  if (isPartnerRole(user.role)) {
    const resolver = options.resolvePartner ?? resolveAndVerifyPartnerProfile;
    try {
      const profile = await resolver(user, { bearerToken: options.bearerToken });
      partnerId = profile.partner_id;
      tipeUsaha = profile.tipe_usaha;
      isVerified = profile.is_verified;
    } catch (error) {
      partnerId = user.partnerId ? resolveDbUuid(user.partnerId, 'partner') : null;
      tipeUsaha = user.tipeUsaha ?? null;
      isVerified = error instanceof PartnerForbiddenError ? false : (user.isVerified ?? false);
    }
  }

  return {
    user_id: user.userId,
    name: user.name ?? null,
    role: user.role,
    division: user.division ?? null,
    partner_id: partnerId,
    tipe_usaha: tipeUsaha,
    is_verified: isVerified,
    unit_usaha_id: user.unitUsahaId ?? null,
    is_super_admin: Boolean(user.isSuperAdmin),
    email: user.email ?? null,
    permissions: user.permissions ?? [],
  };
}
