import { QuotationFormItem } from "@/types/quotation";
import { PermintaanItem } from "@/types/permintaan";
import { ProductItem } from "@/types/product";

export const MAX_QUOTATION_ITEM_QUANTITY = 9999;

export interface ParsedQuotationQuantity {
  value: number;
  wasClamped: boolean;
  hadInvalidChar: boolean;
}

/**
 * Membersihkan input kuantitas penawaran agar hanya menerima bilangan bulat positif (1–9.999):
 * - Menolak titik/koma desimal (mis. "1.0" -> 1), huruf, tanda +/-, dan notasi ilmiah (e/E).
 * - Menghapus angka 0 di awal (mis. "0291" -> 291).
 * - Membatasi nilai maksimal ke 9.999 agar tidak overflow NUMERIC(15,2) maupun merusak layout.
 */
export function parseQuotationQuantityInput(rawValue: string): ParsedQuotationQuantity {
  if (!rawValue) {
    return { value: 0, wasClamped: false, hadInvalidChar: false };
  }

  const hadInvalidChar = /\D/.test(rawValue);
  // Jika user mengetik/paste desimal seperti "1.0" atau "1,5", ambil hanya bagian bilangan bulat sebelum pemisah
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

/**
 * Validasi terpusat formulir Buat Penawaran sesuai PRD (UC-04, BR-06, BR-13):
 * 1. Anti-duplikasi: permintaan berstatus "Sudah ditawarkan" tidak boleh ditawar ulang (BR-13).
 * 2. Kelengkapan: pelanggan wajib ada, minimal 1 item jasa, setiap baris pilih jasa & jumlah >= 1 (UC-04).
 * 3. Integritas katalog: seluruh item wajib bertipe Jasa dan berstatus Aktif (BR-13, UC-04).
 * Partner bebas mengatur jumlah (>= 1) dan menambahkan beberapa jasa aktif sesuai kebutuhan.
 */
export function validateQuotationForm(params: {
  permintaanData: PermintaanItem | null;
  selectedCustomerId: string;
  items: QuotationFormItem[];
  catalogProducts?: ProductItem[];
  quotationDate?: string;
  validUntil?: string;
}): QuotationValidationResult {
  const {
    permintaanData,
    selectedCustomerId,
    items,
    catalogProducts = [],
    quotationDate,
    validUntil,
  } = params;

  // 1. Cek anti-duplikasi permintaan (BR-13)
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

  // 2. Cek pelanggan
  if (!selectedCustomerId && !permintaanData) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Silakan pilih pelanggan terlebih dahulu.",
    };
  }

  // 2b. Cek tanggal penawaran & masa berlaku bila dikirim dari form
  if (quotationDate !== undefined && !quotationDate.trim()) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Pilih tanggal penawaran terlebih dahulu.",
    };
  }
  if (validUntil !== undefined && !validUntil.trim()) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Pilih tanggal berlaku sampai terlebih dahulu.",
    };
  }
  if (quotationDate && validUntil && validUntil < quotationDate) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Tanggal berlaku sampai tidak boleh lebih awal dari tanggal penawaran.",
    };
  }

  // 3. Cek item kosong (UC-04 Exception Flow)
  if (items.length === 0) {
    return {
      isValid: false,
      bannerType: "error",
      errorMessage: "Data belum lengkap. Tambahkan minimal 1 item jasa aktif pada penawaran.",
    };
  }

  // 4. Cek jasa belum dipilih, jumlah bukan bilangan bulat 1–9.999, atau harga <= 0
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

  // 5. Validasi BR-13 & UC-04: item hanya boleh Jasa aktif (bukan Produk fisik dan bukan Jasa Nonaktif)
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

  return {
    isValid: true,
    errorMessage: null,
    bannerType: "error",
  };
}
