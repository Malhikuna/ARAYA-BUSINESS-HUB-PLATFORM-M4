import { ProductCategory, ProductFormErrors } from "@/types/product";

export const MAX_PRODUCT_NAME_LENGTH = 50;
export const MIN_PRODUCT_NAME_LENGTH = 3;
export const MAX_PRODUCT_PRICE_DIGITS = 12;
export const MIN_PRODUCT_DESCRIPTION_LENGTH = 10;
export const MAX_PRODUCT_DESCRIPTION_LENGTH = 250;
export const MAX_PRODUCT_UNIT_LENGTH = 12;
export const PRODUCT_UNIT_LETTERS_REGEX = /^[A-Za-z]+$/;
export const MAX_PRODUCT_STOCK_DIGITS = 6;
export const MAX_PRODUCT_STOCK = 999_999;

export interface ValidateProductFormInput {
  partnerId?: string;
  name: string;
  category: "" | ProductCategory;
  price: string;
  description: string;
  unit?: string;
  stock?: string;
  isAdmin: boolean;
  isEdit: boolean;
}

/**
 * Mengurai string harga positif (bilangan bulat atau maks. 2 desimal) ke sen BigInt
 * tanpa melempar SyntaxError pada input desimal atau karakter tak valid.
 */
export function parsePositivePriceToCents(raw: string): bigint | null {
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [intPart, fracRaw = ""] = trimmed.split(".");
  const normalizedInt = intPart.replace(/^0+/, "") || "0";
  if (normalizedInt.length > MAX_PRODUCT_PRICE_DIGITS) return null;
  const cents = BigInt(normalizedInt) * BigInt(100) + BigInt(fracRaw.padEnd(2, "0"));
  return cents > BigInt(0) ? cents : null;
}

/**
 * Validasi formulir Tambah/Ubah Produk & Jasa yang selaras dengan skema Zod backend (BR-04 & PRD 4.5).
 */
export function validateProductForm(input: ValidateProductFormInput): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const isProduct = input.category === "Produk";
  const isService = input.category === "Jasa";
  const label = isProduct ? "produk" : isService ? "jasa" : "item katalog";

  if (input.isAdmin && !input.isEdit && !input.partnerId?.trim()) {
    errors.partnerId = "Pilih partner pemilik item katalog terlebih dahulu.";
  }

  // Nama produk/jasa selaras dengan product.schema.ts (min 3, maks 50, wajib mengandung huruf, bukan angka saja)
  const cleanName = input.name.trim();
  if (!cleanName) {
    errors.name = isService
      ? "Isi nama jasa, misalnya Paket konsultasi bisnis."
      : `Isi nama ${label}.`;
  } else if (cleanName.length < MIN_PRODUCT_NAME_LENGTH) {
    errors.name = `Nama ${label} minimal ${MIN_PRODUCT_NAME_LENGTH} karakter.`;
  } else if (cleanName.length > MAX_PRODUCT_NAME_LENGTH) {
    errors.name = `Nama ${label} maksimal ${MAX_PRODUCT_NAME_LENGTH} karakter.`;
  } else if (/^\d+$/.test(cleanName.replace(/\s/g, ""))) {
    errors.name = `Nama ${label} tidak boleh hanya berupa angka.`;
  } else if (!/[a-zA-Z]/.test(cleanName)) {
    errors.name = `Nama ${label} harus mengandung huruf.`;
  }

  // Pada mode tambah Admin, kategori otomatis diturunkan dari Partner pemilik (input kategori disembunyikan)
  if (!input.category && !(input.isAdmin && !input.isEdit && !input.partnerId?.trim())) {
    errors.category = "Pilih kategori produk atau jasa terlebih dahulu.";
  }

  if (parsePositivePriceToCents(input.price) === null) {
    errors.price = isService
      ? "Isi harga dengan angka, misalnya 1500000."
      : "Isi harga satuan acuan, misalnya 1.500.000.";
  }

  const cleanUnit = input.unit?.trim() || "";
  if (!cleanUnit) {
    errors.unit = isService
      ? "Pilih atau ketik satuan jasa, misalnya Paket, Jam, atau Sesi."
      : "Pilih atau ketik satuan barang, misalnya Unit, Pcs, atau Box.";
  } else if (!PRODUCT_UNIT_LETTERS_REGEX.test(cleanUnit)) {
    errors.unit = "Satuan hanya boleh berisi huruf tanpa angka, spasi, atau simbol.";
  } else if (cleanUnit.length > MAX_PRODUCT_UNIT_LENGTH) {
    errors.unit = `Satuan maksimal ${MAX_PRODUCT_UNIT_LENGTH} huruf.`;
  }

  // Biarkan stock === undefined lolos untuk pemanggil tanpa field stok; tolak string kosong eksplisit sesuai BE PR #134.
  if (isProduct && input.stock !== undefined) {
    const cleanStock = input.stock.trim();
    if (!cleanStock) {
      errors.stock = "Stok awal produk wajib diisi (minimal 0).";
    } else if (!/^\d+$/.test(cleanStock) || Number(cleanStock) > MAX_PRODUCT_STOCK) {
      errors.stock = "Stok harus berupa bilangan bulat 0–999.999 unit.";
    }
  }

  const cleanDescription = input.description.trim();
  if (cleanDescription.length < MIN_PRODUCT_DESCRIPTION_LENGTH) {
    errors.description = `Deskripsi wajib diisi (minimal ${MIN_PRODUCT_DESCRIPTION_LENGTH} karakter).`;
  } else if (cleanDescription.length > MAX_PRODUCT_DESCRIPTION_LENGTH) {
    errors.description = `Deskripsi maksimal ${MAX_PRODUCT_DESCRIPTION_LENGTH} karakter.`;
  }

  return errors;
}

export function mapServerProductFieldErrors(
  fields?: Record<string, string>
): Partial<ProductFormErrors> | undefined {
  if (!fields) return undefined;
  const mapped: Partial<ProductFormErrors> = {};
  if (fields.partner_id) mapped.partnerId = fields.partner_id;
  if (fields.name) mapped.name = fields.name;
  if (fields.type) mapped.category = fields.type;
  if (fields.price) mapped.price = fields.price;
  if (fields.unit) mapped.unit = fields.unit;
  if (fields.stock) mapped.stock = fields.stock;
  if (fields.description) mapped.description = fields.description;
  return Object.keys(mapped).length > 0 ? mapped : undefined;
}
