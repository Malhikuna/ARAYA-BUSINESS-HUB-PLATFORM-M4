import { prisma } from '../prisma';
import {
  MIN_PHONE_DIGITS,
  MAX_PHONE_DIGITS,
  getPhoneLookupVariants,
} from '../phone-format';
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
  const phone = input.phone?.trim();
  const hasAddressProp = input.address !== undefined;
  const rawAddress = typeof input.address === 'string' ? input.address.trim() : '';
  const address = hasAddressProp ? (rawAddress || null) : undefined;
  const partnerId = typeof input.partner_id === 'string' ? input.partner_id.trim().toLowerCase() : undefined;

  if (!isUpdate || input.name !== undefined) {
    if (!name) {
      fields.name = 'Nama pelanggan wajib diisi.';
    } else if (name.length > 150) {
      fields.name = 'Nama pelanggan maksimal 150 karakter.';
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
    } else if (email.length > 255) {
      fields.email = 'Email pelanggan maksimal 255 karakter.';
    }
  }

  if (!isUpdate || input.phone !== undefined) {
    if (!phone) {
      fields.phone = 'Nomor telepon pelanggan wajib diisi.';
    } else if (phone.length > 20) {
      fields.phone = 'Nomor telepon maksimal 20 karakter.';
    } else if (/\s/.test(phone)) {
      fields.phone = 'Nomor telepon tidak boleh mengandung spasi.';
    } else if (!/^\+?[0-9-]+$/.test(phone)) {
      fields.phone = 'Nomor telepon hanya boleh angka, tanda hubung (-), atau tanda + di awal.';
    } else {
      const digitsOnly = phone.replace(/\D/g, '');
      const compactPhone = phone.replace(/-/g, '');
      if (digitsOnly.length < MIN_PHONE_DIGITS) {
        fields.phone = `Nomor telepon minimal ${MIN_PHONE_DIGITS} digit.`;
      } else if (digitsOnly.length > MAX_PHONE_DIGITS) {
        fields.phone = `Nomor telepon maksimal ${MAX_PHONE_DIGITS} digit.`;
      } else if (!/^(?:\+628|08)[1-9]/.test(compactPhone)) {
        fields.phone = 'Nomor telepon harus diawali +628 (atau 08) dengan kode operator valid (81–89).';
      }
    }
  }

  if (!isUpdate && partnerId && !UUID_REGEX.test(partnerId)) {
    fields.partner_id = 'Partner pemilik tidak valid.';
  }

  if (Object.keys(fields).length > 0) {
    throw new CustomerValidationError('Data pelanggan tidak valid.', fields);
  }

  return {
    name,
    email,
    phone,
    address,
    partner_id: partnerId || undefined,
  };
}

export async function getCustomers(query: GetCustomersQuery = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;
  const search = query.search?.trim();

  const where: Record<string, unknown> = {};
  if (query.partner_id && UUID_REGEX.test(query.partner_id)) {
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

  const [items, total] = await Promise.all([
    prisma.customers.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
    }),
    prisma.customers.count({ where }),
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

export async function getCustomerById(id: string) {
  const customer = await prisma.customers.findUnique({
    where: { id },
  });

  if (!customer) {
    throw new CustomerNotFoundError(id);
  }

  return customer;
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
      'Pelanggan dengan nomor WhatsApp tersebut sudah terdaftar pada partner ini.'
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
        'Pelanggan dengan nomor WhatsApp tersebut sudah terdaftar pada partner ini.'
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

  const [quotationCount, invoiceCount] = await Promise.all([
    prisma.quotations.count({ where: { customer_id: id } }),
    prisma.invoices.count({ where: { customer_id: id } }),
  ]);

  if (quotationCount > 0 || invoiceCount > 0) {
    throw new CustomerHasTransactionsError(
      'Pelanggan tidak dapat dihapus karena memiliki riwayat transaksi penawaran atau tagihan aktif.'
    );
  }

  return prisma.customers.delete({
    where: { id },
  });
}
