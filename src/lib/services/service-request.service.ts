import { createHash } from 'node:crypto';
import { getAuthUser } from '../auth/guard';
import { verifyJwt } from '../auth/jwt';
import type { AuthUser } from '../auth/types';
import { getPhoneLookupVariants, toCanonicalIndonesianPhone } from '../phone-format';
import { prisma } from '../prisma';
import {
  SEEDED_PARTNER_JASA_ID,
  SEEDED_USER_PARTNER_JASA_ID,
  SEEDED_CUSTOMER_M1_USER_ID,
  UUID_REGEX,
  createServiceRequestSchema,
  ServiceRequestValidationError,
  ServiceRequestUnprocessableError,
  ServiceRequestForbiddenError,
  ServiceRequestNotFoundError,
} from './service-request.schema';

export * from './service-request.schema';

const SERVICE_KEY_EXPECTED = process.env.SERVICE_KEY || 'araya-m4-service-key-2026';

const DEV_PARTNER_ALIASES: Record<string, string> = {
  ptr_01j9zn5r1d: SEEDED_PARTNER_JASA_ID,
  ptr_01j9zn5r2p: '00000000-0000-0000-0000-000000000002',
  '1': SEEDED_PARTNER_JASA_ID,
  '2': '00000000-0000-0000-0000-000000000002',
  '3': '00000000-0000-0000-0000-000000000003',
};

const DEV_USER_ALIASES: Record<string, string> = {
  usr_mock_partner_001: SEEDED_USER_PARTNER_JASA_ID,
  '2': SEEDED_USER_PARTNER_JASA_ID,
  usr_01j9zp2a8c: SEEDED_CUSTOMER_M1_USER_ID,
  '17': SEEDED_CUSTOMER_M1_USER_ID,
};

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export function normalizeDbUuid(rawId: string | number, namespace: 'partner' | 'user'): string {
  const clean = String(rawId).trim();
  if (UUID_REGEX.test(clean)) return clean.toLowerCase();

  const lower = clean.toLowerCase();
  const aliasMap = namespace === 'partner' ? DEV_PARTNER_ALIASES : DEV_USER_ALIASES;
  if (aliasMap[lower]) return aliasMap[lower];

  const digest = createHash('sha256').update(`araya:${namespace}:${clean}`).digest();
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function isAdminRole(role: string): boolean {
  const lower = role.trim().toLowerCase();
  return lower === 'admin' || lower === 'administrator' || lower === 'super_admin';
}

export function isPartnerRole(role: string): boolean {
  return role.trim().toLowerCase() === 'partner';
}

export interface RequestCaller {
  isServiceCaller: boolean;
  user: AuthUser | null;
  invalidToken?: boolean;
}

export async function resolveRequestCaller(request: Request): Promise<RequestCaller> {
  const callerType = request.headers.get('x-caller-type');
  const serviceKey = request.headers.get('x-service-key');
  if (
    callerType === 'service' ||
    (serviceKey && (serviceKey === SERVICE_KEY_EXPECTED || process.env.NODE_ENV !== 'production'))
  ) {
    return { isServiceCaller: true, user: null };
  }

  const headerUser = getAuthUser(request);
  if (headerUser) return { isServiceCaller: false, user: headerUser };

  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { isServiceCaller: false, user: null };
  }

  const token = authHeader.substring(7).trim();
  if (!token) return { isServiceCaller: false, user: null, invalidToken: true };

  const verification = await verifyJwt(token);
  if (!verification.valid || !verification.payload) {
    return { isServiceCaller: false, user: null, invalidToken: true };
  }

  const { payload } = verification;
  const userId = String(payload.user_id ?? payload.sub ?? '');
  if (!userId || !payload.role) {
    return { isServiceCaller: false, user: null, invalidToken: true };
  }

  return {
    isServiceCaller: false,
    user: {
      userId,
      role: String(payload.role),
      partnerId: payload.partner_id != null ? String(payload.partner_id) : undefined,
      email: payload.email,
      name: payload.name,
    },
  };
}

export async function resolveVerifiedServicePartner(
  user: AuthUser
): Promise<{ partner_id: string; user_id: string }> {
  const dbUserId = normalizeDbUuid(user.userId, 'user');
  const dbPartnerId = user.partnerId ? normalizeDbUuid(user.partnerId, 'partner') : undefined;

  const profile = await prisma.partner_profiles.findFirst({
    where: {
      OR: [...(dbPartnerId ? [{ partner_id: dbPartnerId }] : []), { user_id: dbUserId }],
    },
  });

  if (!profile || !profile.is_verified) {
    throw new ServiceRequestForbiddenError('Profil Partner tidak ditemukan atau belum terverifikasi.');
  }
  if (profile.tipe_usaha !== 'jasa') {
    throw new ServiceRequestForbiddenError('Akses ditolak. Menu Permintaan Jasa hanya untuk Partner bertipe Jasa.');
  }

  return { partner_id: profile.partner_id, user_id: profile.user_id };
}

/**
 * Generator nomor urut atomik permintaan jasa berformat PMT-YYYYMM-XXXX (BR-12).
 */
export async function generateServiceRequestNumber(tx: PrismaTx): Promise<string> {
  const now = new Date();
  const wibParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = wibParts.find((p) => p.type === 'year')?.value || String(now.getFullYear());
  const month = wibParts.find((p) => p.type === 'month')?.value || String(now.getMonth() + 1).padStart(2, '0');
  const period = `${year}${month}`;

  const rows = await tx.$queryRaw<Array<{ last_number: bigint }>>`
    INSERT INTO public.document_sequences (document_type, period, last_number, updated_at)
    VALUES ('SERVICE_REQUEST', ${period}, 1, ${now})
    ON CONFLICT (document_type, period)
    DO UPDATE SET last_number = public.document_sequences.last_number + 1, updated_at = ${now}
    RETURNING last_number
  `;
  const nextNumber = rows[0]?.last_number ?? BigInt(1);

  return `PMT-${period}-${String(nextNumber).padStart(4, '0')}`;
}

const SERVICE_REQUEST_INCLUDE = {
  customers: {
    select: { id: true, name: true, email: true, phone: true },
  },
  products_services: {
    select: { id: true, name: true, unit: true, price: true, type: true },
  },
  quotations: {
    select: {
      id: true,
      quotation_number: true,
      status: true,
      total_amount: true,
      created_at: true,
      sent_at: true,
      approved_at: true,
      invoices: {
        select: {
          id: true,
          invoice_number: true,
          status: true,
          created_at: true,
          paid_at: true,
        },
      },
    },
  },
} as const;

export async function createServiceRequest(rawInput: unknown) {
  const parsed = createServiceRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'root';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new ServiceRequestValidationError('Data permintaan jasa tidak valid.', fields);
  }

  const data = parsed.data;
  const targetPartnerId = normalizeDbUuid(data.partner_id, 'partner');
  const normalizedEmail = data.customer_email?.trim() ? data.customer_email.trim().toLowerCase() : null;

  const partner = await prisma.partner_profiles.findUnique({
    where: { partner_id: targetPartnerId },
    select: { partner_id: true, tipe_usaha: true, is_verified: true },
  });

  if (!partner) {
    throw new ServiceRequestValidationError('Partner tujuan tidak ditemukan.', {
      partner_id: `Partner dengan ID '${data.partner_id}' tidak terdaftar.`,
    });
  }
  if (!partner.is_verified) {
    throw new ServiceRequestForbiddenError('Partner tujuan belum terverifikasi.');
  }
  if (partner.tipe_usaha !== 'jasa') {
    throw new ServiceRequestUnprocessableError(
      'Permintaan jasa hanya dapat dikirim ke Partner dengan tipe usaha Jasa.',
      'PARTNER_NOT_SERVICE'
    );
  }

  if (data.product_service_id) {
    const serviceItem = await prisma.products_services.findUnique({
      where: { id: data.product_service_id },
      select: { id: true, partner_id: true, type: true, is_active: true },
    });
    if (
      !serviceItem ||
      serviceItem.partner_id !== partner.partner_id ||
      serviceItem.type !== 'SERVICE' ||
      !serviceItem.is_active
    ) {
      throw new ServiceRequestValidationError('Jasa yang dipilih tidak valid untuk partner tujuan.', {
        product_service_id: 'Jasa diminati tidak ditemukan, nonaktif, atau bukan milik Partner Jasa tujuan.',
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const canonicalPhone = toCanonicalIndonesianPhone(data.customer_phone);
    const phoneVariants = getPhoneLookupVariants(data.customer_phone);
    const existingCustomer = await tx.customers.findFirst({
      where: {
        partner_id: partner.partner_id,
        phone: { in: phoneVariants },
      },
    });

    const customerId = existingCustomer
      ? existingCustomer.id
      : (
          await tx.customers.create({
            data: {
              partner_id: partner.partner_id,
              name: data.customer_name,
              email: normalizedEmail,
              phone: canonicalPhone,
            },
          })
        ).id;

    const requestNumber = await generateServiceRequestNumber(tx);

    return tx.service_requests.create({
      data: {
        request_number: requestNumber,
        partner_id: partner.partner_id,
        customer_id: customerId,
        product_service_id: data.product_service_id ?? null,
        customer_name: data.customer_name,
        customer_email: normalizedEmail,
        customer_phone: canonicalPhone,
        title: data.title,
        description: data.description ?? null,
        status: 'baru',
      },
      include: SERVICE_REQUEST_INCLUDE,
    });
  });
}

export async function getServiceRequests(query: {
  partner_id?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (query.partner_id) where.partner_id = query.partner_id;
  if (query.status) {
    const normalized = query.status.trim().toLowerCase();
    where.status =
      normalized === 'new'
        ? 'baru'
        : normalized === 'quoted'
          ? 'sudah_ditawarkan'
          : normalized;
  }
  if (query.search?.trim()) {
    const s = query.search.trim();
    where.OR = [
      { request_number: { contains: s, mode: 'insensitive' as const } },
      { title: { contains: s, mode: 'insensitive' as const } },
      { customer_name: { contains: s, mode: 'insensitive' as const } },
      { customer_phone: { contains: s, mode: 'insensitive' as const } },
      { products_services: { name: { contains: s, mode: 'insensitive' as const } } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.service_requests.findMany({
      where,
      skip,
      take: limit,
      include: SERVICE_REQUEST_INCLUDE,
      orderBy: { created_at: 'desc' },
    }),
    prisma.service_requests.count({ where }),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      quotation_id: item.quotations?.id ?? null,
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}

export async function getServiceRequestById(id: string, scopedPartnerId?: string) {
  const cleanId = id.trim();
  const isUuid = UUID_REGEX.test(cleanId);
  const item = await prisma.service_requests.findFirst({
    where: isUuid ? { id: cleanId } : { request_number: cleanId },
    include: SERVICE_REQUEST_INCLUDE,
  });

  if (!item) {
    throw new ServiceRequestNotFoundError(id);
  }
  if (scopedPartnerId && item.partner_id !== scopedPartnerId) {
    throw new ServiceRequestForbiddenError('Anda tidak memiliki akses ke permintaan jasa milik Partner lain.');
  }

  return {
    ...item,
    quotation_id: item.quotations?.id ?? null,
  };
}
