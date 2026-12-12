import { ProductCategory, ProductFormErrors } from "@/types/product";

export const MAX_PRODUCT_NAME_LENGTH = 50;
export const MIN_PRODUCT_NAME_LENGTH = 3;
export const MAX_PRODUCT_PRICE_DIGITS = 12;
export const MIN_PRODUCT_DESCRIPTION_LENGTH = 10;

export interface ValidateProductFormInput {
  partnerId?: string;
  name: string;
  category: "" | ProductCategory;
  price: string;
  description: string;
  unit?: string;
  isAdmin: boolean;
  isEdit: boolean;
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

  if (!input.price.trim() || BigInt(input.price.trim()) <= BigInt(0)) {
    errors.price = isService
      ? "Isi harga dengan angka, misalnya 1500000."
      : "Isi harga satuan acuan, misalnya 1.500.000.";
  }

  if (!input.unit?.trim()) {
    errors.unit = isService
      ? "Pilih atau ketik satuan jasa, misalnya Paket, Jam, atau Sesi."
      : "Pilih atau ketik satuan barang, misalnya Unit, Pcs, atau Box.";
  }

  if (input.description.trim().length < MIN_PRODUCT_DESCRIPTION_LENGTH) {
    errors.description = `Deskripsi wajib diisi (minimal ${MIN_PRODUCT_DESCRIPTION_LENGTH} karakter).`;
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
  if (fields.description) mapped.description = fields.description;
  return Object.keys(mapped).length > 0 ? mapped : undefined;
}
