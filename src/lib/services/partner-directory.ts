/**
 * Satu pintu stub daftar Partner terverifikasi di Modul 4 (PRD v4.2 / Mitigasi API M3).
 * Seluruh pemakaian dropdown "Partner pemilik" & filter Partner di FE/BE memanggil partnerService.listVerified().
 * Saat API daftar Partner M3 siap, cukup ganti implementasi fungsi di modul ini tanpa mengubah halaman.
 */

export const SEEDED_PARTNER_JASA_ID = '00000000-0000-0000-0000-000000000001';
export const SEEDED_PARTNER_PRODUK_ID = '00000000-0000-0000-0000-000000000002';
export const SEEDED_PARTNER_UNVERIFIED_ID = '00000000-0000-0000-0000-000000000003';

export type VerifiedPartnerTipeUsaha = 'PRODUCT' | 'SERVICE';
export type VerifiedPartnerRole = 'PARTNER_PRODUCT' | 'PARTNER_SERVICE';

export interface VerifiedPartnerRecord {
  partner_id: string;
  nama_usaha: string;
  tipe_usaha: VerifiedPartnerTipeUsaha;
  is_verified: boolean;
  partnerRole: VerifiedPartnerRole;
}

const PARTNER_STUB_RECORDS: readonly VerifiedPartnerRecord[] = [
  {
    partner_id: SEEDED_PARTNER_PRODUK_ID,
    nama_usaha: 'Mitra Retail Nusantara',
    tipe_usaha: 'PRODUCT',
    is_verified: true,
    partnerRole: 'PARTNER_PRODUCT',
  },
  {
    partner_id: SEEDED_PARTNER_JASA_ID,
    nama_usaha: 'Studio Kreasi Mandiri',
    tipe_usaha: 'SERVICE',
    is_verified: true,
    partnerRole: 'PARTNER_SERVICE',
  },
  {
    partner_id: SEEDED_PARTNER_UNVERIFIED_ID,
    nama_usaha: 'Toko Menunggu Verifikasi',
    tipe_usaha: 'PRODUCT',
    is_verified: false,
    partnerRole: 'PARTNER_PRODUCT',
  },
];

let cachedVerifiedPartners: readonly VerifiedPartnerRecord[] = PARTNER_STUB_RECORDS.filter(
  (partner) => partner.is_verified
);
const subscribers = new Set<() => void>();

export const partnerService = {
  /** Mengembalikan hanya Partner yang berstatus terverifikasi (is_verified = true). */
  listVerified(tipeFilter?: VerifiedPartnerTipeUsaha): VerifiedPartnerRecord[] {
    return cachedVerifiedPartners.filter(
      (partner) => partner.is_verified && (!tipeFilter || partner.tipe_usaha === tipeFilter)
    );
  },

  findVerifiedById(partnerId?: string | null): VerifiedPartnerRecord | undefined {
    if (!partnerId) return undefined;
    const normalized = partnerId.trim().toLowerCase();
    return cachedVerifiedPartners.find(
      (partner) => partner.is_verified && partner.partner_id.toLowerCase() === normalized
    );
  },

  resolveDefaultPartnerForRole(role: VerifiedPartnerRole): VerifiedPartnerRecord {
    const matched = cachedVerifiedPartners.find(
      (partner) => partner.is_verified && partner.partnerRole === role
    );
    return matched ?? cachedVerifiedPartners[0] ?? PARTNER_STUB_RECORDS[0];
  },

  /** Perbarui cache satu pintu dari DB partner_profiles / API M3 agar FE dan BE selalu sinkron. */
  setVerifiedRecords(records: VerifiedPartnerRecord[]): void {
    const verified = records.filter((partner) => partner.is_verified);
    if (verified.length === 0) return;
    cachedVerifiedPartners = verified;
    subscribers.forEach((cb) => cb());
  },

  getSnapshot(): readonly VerifiedPartnerRecord[] {
    return cachedVerifiedPartners;
  },

  subscribe(callback: () => void): () => void {
    subscribers.add(callback);
    return () => {
      subscribers.delete(callback);
    };
  },
};
