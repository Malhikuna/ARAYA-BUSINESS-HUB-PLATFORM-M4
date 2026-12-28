import { QuotationFormItem, QuotationLineItem } from "@/types/quotation";
import { PermintaanItem } from "@/types/permintaan";
import { ProductItem } from "@/types/product";

export const MAX_QUOTATION_ITEM_QUANTITY = 9999;
export const MAX_QUOTATION_NOTES_LENGTH = 2000;
export const MAX_QUOTATION_ITEM_DESC_LENGTH = 900;
export const MAX_QUOTATION_COMBINED_DESC_LENGTH = 1000;
export const MAX_QUOTATION_UNIT_PRICE = 999_999_999_999;
export const MAX_QUOTATION_AMOUNT = 9_999_999_999_999;

const MAX_QUOTATION_AMOUNT_BIG = BigInt(MAX_QUOTATION_AMOUNT);
const MAX_QUOTATION_UNIT_PRICE_BIG = BigInt(MAX_QUOTATION_UNIT_PRICE);
const RUPIAH_LIMIT_LABEL = "Rp 9.999.999.999.999";

export interface ParsedQuotationQuantity {
  value: number;
  wasClamped: boolean;
  hadInvalidChar: boolean;
}

/**
 * Membersihkan input kuantitas penawaran agar hanya menerima bilangan bulat positif (1–9.999).
 */
export function parseQuotationQuantityInput(rawValue: string): ParsedQuotationQuantity {
  if (!rawValue) {
    return { value: 0, wasClamped: false, hadInvalidChar: false };
  }

  const hadInvalidChar = /\D/.test(rawValue);
  const integerSegment = rawValue.split(/[.,]/)[0] ?? "";
  const digitsOnly = integerSegment.replace(/\D/g, "").replace(/^0+/, "");

  if (!digitsOnly) {
    return { value: 0, wasClamped: false, hadInvalidChar };
  }

  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isSafeInteger(parsed) || parsed > MAX_QUOTATION_ITEM_QUANTITY) {
    return { value: MAX_QUOTATION_ITEM_QUANTITY, wasClamped: true, hadInvalidChar };
  }

  return { value: parsed, wasClamped: false, hadInvalidChar };
}

export interface QuotationValidationResult {
  isValid: boolean;
  errorMessage: string | null;
  bannerType: "error" | "warning";
  actionHref?: string;
  actionLabel?: string;
}

function validateQuotationAmountsAndDescriptions(
  items: Array<Pick<QuotationLineItem, "name" | "description" | "quantity" | "unit_price">>,
  notes?: string,
  discountAmount = 0
): string | null {
  if (notes && notes.trim().length > MAX_QUOTATION_NOTES_LENGTH) {
    return `Catatan penawaran maksimal ${MAX_QUOTATION_NOTES_LENGTH.toLocaleString("id-ID")} karakter.`;
  }

  let subtotalBig = BigInt(0);
  for (const item of items) {
    const descTrimmed = (item.description || "").trim();
    if (descTrimmed.length > MAX_QUOTATION_ITEM_DESC_LENGTH) {
      return `Deskripsi item "${item.name}" maksimal ${MAX_QUOTATION_ITEM_DESC_LENGTH} karakter.`;
    }
    const combinedDesc = descTrimmed ? `${item.name} — ${descTrimmed}` : item.name;
    if (combinedDesc.length > MAX_QUOTATION_COMBINED_DESC_LENGTH) {
      return `Gabungan nama dan deskripsi item "${item.name}" melebihi ${MAX_QUOTATION_COMBINED_DESC_LENGTH} karakter.`;
    }
    const unitPriceBig = BigInt(Math.round(item.unit_price));
    if (unitPriceBig <= BigInt(0) || unitPriceBig > MAX_QUOTATION_UNIT_PRICE_BIG) {
      return `Harga satuan "${item.name}" wajib antara Rp 1 hingga Rp 999.999.999.999.`;
    }
    const lineSubtotalBig = BigInt(item.quantity) * unitPriceBig;
    if (lineSubtotalBig > MAX_QUOTATION_AMOUNT_BIG) {
      return `Subtotal item "${item.name}" melebihi batas maksimal ${RUPIAH_LIMIT_LABEL}.`;
    }
    subtotalBig += lineSubtotalBig;
  }

  const discountBig =
    Number.isFinite(discountAmount) && discountAmount > 0
      ? BigInt(Math.round(discountAmount))
      : BigInt(0);
  const totalBig = subtotalBig > discountBig ? subtotalBig - discountBig : BigInt(0);
  if (subtotalBig > MAX_QUOTATION_AMOUNT_BIG || totalBig > MAX_QUOTATION_AMOUNT_BIG) {
    return `Total penawaran melebihi batas maksimal ${RUPIAH_LIMIT_LABEL}.`;
  }
  return null;
}

/**
 * Validasi terpusat formulir Buat Penawaran sesuai PRD (UC-04, BR-06, BR-13) & skema BE v4.2.
 */
export function validateQuotationForm(params: {
  permintaanData: PermintaanItem | null;
  selectedCustomerId: string;
  items: QuotationFormItem[];
  catalogProducts?: ProductItem[];
  quotationDate?: string;
  validUntil?: string;
  notes?: string;
}): QuotationValidationResult {
  const {
    permintaanData,
    selectedCustomerId,
    items,
    catalogProducts = [],
    quotationDate,
    validUntil,
    notes,
  } = params;

  if (permintaanData && permintaanData.status === "Sudah ditawarkan") {
    const reqLabel = permintaanData.displayCode || permintaanData.id;
    const existingQuo =
      permintaanData.quotationNumber ||
      `PNW-${permintaanData.id.replace(/^PMT-?/i, "")}`;
    const targetId = permintaanData.quotationId || existingQuo;
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: `Permintaan ${reqLabel} sudah memiliki penawaran (${existingQuo}). Setiap permintaan hanya dapat memiliki satu penawaran.`,
      actionHref: `/penawaran/lihat/${encodeURIComponent(targetId)}`,
      actionLabel: `Lihat penawaran ${existingQuo}`,
    };
  }

  if (!selectedCustomerId && !permintaanData) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Silakan pilih pelanggan terlebih dahulu.",
    };
  }

  if (quotationDate !== undefined && !quotationDate.trim()) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Pilih tanggal penawaran terlebih dahulu.",
    };
  }
  if (quotationDate && validUntil && validUntil.trim() && validUntil < quotationDate) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.",
    };
  }

  if (items.length === 0) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Tambahkan minimal 1 item jasa aktif pada penawaran.",
    };
  }

  const hasInvalidService = items.some((it) => !it.product_service_id);
  const hasInvalidQty = items.some(
    (it) => !Number.isInteger(it.quantity) || it.quantity <= 0 || it.quantity > MAX_QUOTATION_ITEM_QUANTITY
  );
  if (hasInvalidService || hasInvalidQty) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: `Data belum lengkap atau tidak valid. Pilih jasa aktif dan isi jumlah berupa bilangan bulat 1–${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}, lalu simpan lagi.`,
    };
  }
  if (items.some((it) => !Number.isFinite(it.unit_price) || it.unit_price <= 0)) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap atau tidak valid. Harga satuan setiap jasa wajib lebih dari Rp 0.",
    };
  }

  const amountDescError = validateQuotationAmountsAndDescriptions(items, notes);
  if (amountDescError) {
    return { isValid: false, bannerType: "error", errorMessage: amountDescError };
  }

  for (const item of items) {
    const catalogMatch = catalogProducts.find((p) => p.id === item.product_service_id);
    const resolvedCategory = catalogMatch?.category || item.category;
    if (resolvedCategory && resolvedCategory !== "Jasa") {
      return {
        isValid: false,
        bannerType: "error",
        errorMessage: `Item "${item.name}" bukan layanan jasa. Penawaran hanya dapat berisi layanan jasa aktif.`,
      };
    }
    if (catalogMatch && catalogMatch.status !== "Aktif") {
      return {
        isValid: false,
        bannerType: "error",
        errorMessage: `Jasa "${catalogMatch.name}" sedang nonaktif. Hanya layanan jasa aktif yang dapat dimasukkan ke penawaran.`,
      };
    }
  }

  return { isValid: true, errorMessage: null, bannerType: "error" };
}

/**
 * Validasi terpusat modal ubah/revisi penawaran agar sinkron dengan batas BE v4.2.
 */
export function validateQuotationEditForm(params: {
  quotationDate: string;
  validUntil: string;
  notes: string;
  items: QuotationLineItem[];
  discountAmount?: number;
}): string | null {
  if (!params.quotationDate.trim()) {
    return "Data belum lengkap. Tanggal penawaran wajib diisi.";
  }
  if (params.validUntil && params.validUntil < params.quotationDate) {
    return "Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.";
  }
  if (params.items.length === 0) {
    return "Data belum lengkap. Minimal 1 item layanan jasa wajib tersedia.";
  }
  if (
    params.items.some(
      (it) => !Number.isInteger(it.quantity) || it.quantity <= 0 || it.quantity > MAX_QUOTATION_ITEM_QUANTITY
    )
  ) {
    return `Jumlah setiap item wajib bilangan bulat 1–${MAX_QUOTATION_ITEM_QUANTITY.toLocaleString("id-ID")}.`;
  }
  if (params.items.some((it) => !Number.isFinite(it.unit_price) || it.unit_price <= 0)) {
    return "Data belum lengkap atau tidak valid. Harga satuan setiap jasa wajib lebih dari Rp 0.";
  }
  return validateQuotationAmountsAndDescriptions(params.items, params.notes, params.discountAmount);
}

/**
 * Mendeteksi apakah daftar item penawaran benar-benar diubah agar edit catatan/tanggal
 * tetap berhasil meski salah satu jasa lama sudah dinonaktifkan di katalog (#9).
 */
export function haveQuotationItemsChanged(
  original: QuotationLineItem[],
  current: QuotationLineItem[]
): boolean {
  if (original.length !== current.length) return true;
  for (let i = 0; i < original.length; i += 1) {
    const a = original[i];
    const b = current[i];
    if (
      a.product_service_id !== b.product_service_id ||
      a.quantity !== b.quantity ||
      a.unit_price !== b.unit_price ||
      a.name !== b.name ||
      (a.description || "") !== (b.description || "")
    ) {
      return true;
    }
  }
  return false;
}
