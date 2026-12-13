import { prisma } from '../prisma';
import { getPhoneLookupVariants, validateIndonesianPhone } from '../phone-format';
import {
  getPartnerProfileById,
  partnerExistsInDb,
  SEEDED_PARTNER_JASA_ID,
} from './partner-profile.service';

export interface CustomerInput {
  name: string;
  email?: string | null;
  phone: string;
  address?: string | null;
  partner_id?: string | null;
}

export interface GetCustomersQuery {
  search?: string;
  partner_id?: string;
  page?: number;
  limit?: number;
}

export class CustomerValidationError extends Error {
  code = 'VALIDATION_ERROR';
  fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string>) {
    super(message);
    this.name = 'CustomerValidationError';
    this.fields = fields;
  }
}

export class DuplicateCustomerError extends Error {
  code: string;
  field: 'phone';

  constructor(field: 'phone', message: string) {
    super(message);
    this.name = 'DuplicateCustomerError';
    this.field = field;
    this.code = 'DUPLICATE_PHONE';
  }
}

export class CustomerNotFoundError extends Error {
  code = 'CUSTOMER_NOT_FOUND';

  constructor(id: string) {
    super(`Pelanggan dengan ID '${id}' tidak ditemukan.`);
    this.name = 'CustomerNotFoundError';
  }
}

export class CustomerHasTransactionsError extends Error {
  code = 'CANNOT_DELETE_CUSTOMER';

  constructor(message: string) {
    super(message);
    this.name = 'CustomerHasTransactionsError';
  }
}

export class CustomerUnprocessableError extends Error {
  code = 'UNPROCESSABLE_ENTITY';
  fields?: Record<string, string>;

  constructor(message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'CustomerUnprocessableError';
    this.fields = fields;
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ValidatedCustomerData {
  name?: string;
  email?: string | null;
  phone?: string;
  address?: string | null;
  partner_id?: string;
}

/**
 * Validasi input pelanggan (PRD v4.2):
 * - Wajib: nama & nomor WhatsApp/telepon.
 * - Opsional: email (divalidasi formatnya jika diisi, tidak harus unik) & alamat.
 */
export function validateCustomerInput(
  input: Partial<CustomerInput>,
  isUpdate = false
): ValidatedCustomerData {
  const fields: Record<string, string> = {};

  const name = input.name?.trim();
  const hasEmailProp = input.email !== undefined;
  const rawEmail = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const email = hasEmailProp ? (rawEmail || null) : undefined;
  const rawPhone = input.phone?.trim();
  const hasAddressProp = input.address !== undefined;
  const rawAddress = typeof input.address === 'string' ? input.address.trim() : '';
  const address = hasAddressProp ? (rawAddress || null) : undefined;
  const partnerId = typeof input.partner_id === 'string' ? input.partner_id.trim().toLowerCase() : undefined;

  if (!isUpdate || input.name !== undefined) {
    if (!name) {
      fields.name = 'Nama pelanggan wajib diisi.';
    } else if (name.length > 80) {
      fields.name = 'Nama pelanggan maksimal 80 karakter.';
    } else if (/^\d+$/.test(name.replace(/\s/g, ''))) {
      fields.name = 'Nama pelanggan tidak boleh hanya berupa angka.';
    } else if (!/[a-zA-Z]/.test(name)) {
      fields.name = 'Nama pelanggan harus mengandung huruf.';
    } else if (name.length < 3) {
      fields.name = 'Nama pelanggan minimal 3 karakter.';
    }
  }

  if (email) {
    if (!EMAIL_REGEX.test(email)) {
      fields.email = 'Format email pelanggan tidak valid.';
    } else if (email.length > 100) {
      fields.email = 'Email pelanggan maksimal 100 karakter.';
    }
  }

  if (address && address.length > 160) {
    fields.address = 'Alamat pelanggan maksimal 160 karakter.';
  }

  // PRD Bab 4.5 #2 & BR-04: format tunggal WhatsApp Indonesia +62 (10-14 digit termasuk kode negara 62, selaras dengan FE).
  if (!isUpdate || input.phone !== undefined) {
    if (!rawPhone) {
      fields.phone = 'Nomor telepon pelanggan wajib diisi.';
    } else {
      const phoneError = validateIndonesianPhone(rawPhone);
      if (phoneError) {
        fields.phone = phoneError;
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    throw new CustomerValidationError('Data belum lengkap atau tidak valid.', fields);
  }

  return {
    name,
    email,
    phone: rawPhone ? `+${rawPhone.replace(/\D/g, '')}` : undefined,
    address,
    partner_id: partnerId || undefined,
  };
}

function deriveCustomerSource(counts: {
  service_requests: number;
  orders: number;
  invoices: number;
}): 'Permintaan jasa' | 'Checkout katalog' | 'Input partner' {
  if (counts.service_requests > 0) return 'Permintaan jasa';
  if (counts.orders > 0 || counts.invoices > 0) return 'Checkout katalog';
  return 'Input partner';
}

export async function getCustomers(query: GetCustomersQuery = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;
  const search = query.search?.trim();

  if (query.partner_id && !UUID_REGEX.test(query.partner_id)) {
    return {
      items: [],
      meta: { page, limit, total: 0, totalPages: 1 },
    };
  }

  const where: Record<string, unknown> = {};
  if (query.partner_id) {
    where.partner_id = query.partner_id.toLowerCase();
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' as const } },
      { email: { contains: search, mode: 'insensitive' as const } },
      { phone: { contains: search, mode: 'insensitive' as const } },
      { address: { contains: search, mode: 'insensitive' as const } },
    ];
  }

  const [rawItems, total] = await Promise.all([
    prisma.customers.findMany({
      where,
      skip,
      take: limit,
      include: {
        _count: {
          select: {
            service_requests: true,
            orders: true,
            invoices: { where: { quotation_id: null, shipping_address: { not: null } } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
    }),
    prisma.customers.count({ where }),
  ]);

  const items = rawItems.map(({ _count, ...row }) => ({
    ...row,
    source: deriveCustomerSource(_count),
  }));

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

export async function getCustomerById(id: string) {
  if (!UUID_REGEX.test(id)) {
    throw new CustomerNotFoundError(id);
  }
  const customer = await prisma.customers.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          service_requests: true,
          orders: true,
          invoices: { where: { quotation_id: null, shipping_address: { not: null } } },
        },
      },
    },
  });

  if (!customer) {
    throw new CustomerNotFoundError(id);
  }

  const { _count, ...row } = customer;
  return {
    ...row,
    source: deriveCustomerSource(_count),
  };
}

export async function createCustomer(
  rawInput: CustomerInput,
  authPartnerId?: string,
  options: { isAdmin?: boolean } = {}
) {
  const valid = validateCustomerInput(rawInput);

  let partnerId: string;
  if (authPartnerId) {
    partnerId = authPartnerId;
    const partnerValid = await partnerExistsInDb(partnerId);
    if (!partnerValid) {
      throw new CustomerValidationError('Partner pemilik tidak ditemukan.', {
        partner_id: `Partner dengan ID '${partnerId}' tidak terdaftar.`,
      });
    }
  } else if (options.isAdmin) {
    if (!valid.partner_id) {
      throw new CustomerUnprocessableError(
        'Partner pemilik wajib dipilih oleh Administrator Penjualan.',
        { partner_id: 'Field partner_id wajib diisi untuk Administrator Penjualan.' }
      );
    }
    if (!UUID_REGEX.test(valid.partner_id)) {
      throw new CustomerUnprocessableError('Partner pemilik tidak valid.', {
        partner_id: `Format partner_id '${valid.partner_id}' harus berupa UUID valid.`,
      });
    }
    const profile = await getPartnerProfileById(valid.partner_id);
    if (!profile) {
      throw new CustomerUnprocessableError('Partner pemilik tidak ditemukan.', {
        partner_id: `Partner dengan ID '${valid.partner_id}' tidak terdaftar.`,
      });
    }
    if (!profile.is_verified) {
      throw new CustomerUnprocessableError('Partner pemilik belum terverifikasi.', {
        partner_id: 'Hanya partner berstatus terverifikasi yang dapat dikaitkan ke pelanggan.',
      });
    }
    partnerId = profile.partner_id;
  } else {
    if (valid.partner_id && !UUID_REGEX.test(valid.partner_id)) {
      throw new CustomerValidationError('Data belum lengkap atau tidak valid.', {
        partner_id: 'Partner pemilik tidak valid.',
      });
    }
    partnerId = valid.partner_id ?? SEEDED_PARTNER_JASA_ID;
    const partnerValid = await partnerExistsInDb(partnerId);
    if (!partnerValid) {
      throw new CustomerValidationError('Partner pemilik tidak ditemukan.', {
        partner_id: `Partner dengan ID '${partnerId}' tidak terdaftar.`,
      });
    }
  }

  // Anti-duplikasi berdasarkan (partner_id, phone); email boleh kosong atau sama (PRD v4.2)
  const existingPhone = await prisma.customers.findFirst({
    where: {
      partner_id: partnerId,
      phone: { in: getPhoneLookupVariants(valid.phone as string) },
    },
  });
  if (existingPhone) {
    throw new DuplicateCustomerError(
      'phone',
      'Nomor WhatsApp sudah terdaftar. Gunakan nomor lain.'
    );
  }

  return prisma.customers.create({
    data: {
      partner_id: partnerId,
      name: valid.name as string,
      email: valid.email ?? null,
      phone: valid.phone as string,
      address: valid.address ?? null,
    },
  });
}

export async function updateCustomer(id: string, rawInput: Partial<CustomerInput>) {
  const existing = await getCustomerById(id);
  const valid = validateCustomerInput(rawInput, true);

  // partner_id dikunci saat edit (tidak bisa dipindahkan ke partner lain)
  if (valid.phone) {
    const existingPhone = await prisma.customers.findFirst({
      where: {
        partner_id: existing.partner_id,
        phone: { in: getPhoneLookupVariants(valid.phone) },
        NOT: { id },
      },
    });
    if (existingPhone) {
      throw new DuplicateCustomerError(
        'phone',
        'Nomor WhatsApp sudah terdaftar. Gunakan nomor lain.'
      );
    }
  }

  return prisma.customers.update({
    where: { id },
    data: {
      ...(valid.name !== undefined && { name: valid.name }),
      ...(valid.email !== undefined && { email: valid.email }),
      ...(valid.phone !== undefined && { phone: valid.phone }),
      ...(valid.address !== undefined && { address: valid.address }),
      updated_at: new Date(),
    },
  });
}

export async function deleteCustomer(id: string) {
  await getCustomerById(id);

  const [quotationCount, invoiceCount, orderCount, serviceRequestCount] = await Promise.all([
    prisma.quotations.count({ where: { customer_id: id } }),
    prisma.invoices.count({ where: { customer_id: id } }),
    prisma.orders.count({ where: { customer_id: id } }),
    prisma.service_requests.count({ where: { customer_id: id } }),
  ]);

  if (quotationCount > 0 || invoiceCount > 0 || orderCount > 0 || serviceRequestCount > 0) {
    throw new CustomerHasTransactionsError(
      'Pelanggan tidak dapat dihapus karena memiliki riwayat permintaan, penawaran, tagihan, atau pesanan aktif.'
    );
  }

  return prisma.customers.delete({
    where: { id },
  });
}
