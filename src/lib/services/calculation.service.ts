/**
 * Calculation Service - Modul 4 (Sales & Invoicing)
 * PRO-48: Service kalkulasi subtotal, diskon baris, PPN (Round-Half-Up), dan grand total.
 * Seluruh aritmatika uang menggunakan BigInt terskala (tanpa floating-point JS) sesuai NFR-04.
 */

const MICRO_SCALE = 6;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const HUNDRED = BigInt(100);
const MICRO_FACTOR = BigInt(1000000);
const MICRO_TO_CENTS_DIVISOR = BigInt(10000);
const PRODUCT_TO_CENTS_DIVISOR = BigInt('10000000000');

export class CalculationValidationError extends Error {
  code = 'CALCULATION_VALIDATION_ERROR';
  constructor(message: string) {
    super(message);
    this.name = 'CalculationValidationError';
  }
}

export class EmptyItemsCalculationError extends Error {
  code = 'EMPTY_ITEMS_CALCULATION';
  constructor() {
    super('Kalkulasi gagal: item tidak boleh kosong. Minimal satu item wajib disertakan.');
    this.name = 'EmptyItemsCalculationError';
  }
}

export interface CalculationLineItemInput {
  quantity: number;
  unit_price: number | string;
  discount_amount?: number | string;
  tax_rate?: number | string;
}

export interface FormattedLineAmounts {
  unit_price: string;
  discount_amount: string;
  tax_rate: string;
  subtotal: string;
  net_amount: string;
  tax_amount: string;
  total_amount: string;
}

export interface CalculatedLineItem<T extends CalculationLineItemInput> {
  item: T;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  subtotal: number;
  net_amount: number;
  tax_amount: number;
  total_amount: number;
  formatted: FormattedLineAmounts;
}

export interface CalculationSummary<T extends CalculationLineItemInput> {
  items: Array<
    T & {
      subtotal: number;
      discount_amount: number;
      tax_rate: number;
      tax_amount: number;
      total_amount: number;
      formatted: FormattedLineAmounts;
    }
  >;
  calculatedItems: Array<
    T & {
      subtotal: number;
      discount_amount: number;
      tax_rate: number;
      tax_amount: number;
      total_amount: number;
      formatted: FormattedLineAmounts;
    }
  >;
  subtotal: number;
  total_discount: number;
  discount_amount: number;
  tax_total: number;
  tax_amount: number;
  document_discount: number;
  grand_total: number;
  total_amount: number;
  formatted: {
    subtotal: string;
    total_discount: string;
    tax_total: string;
    document_discount: string;
    grand_total: string;
  };
}

function normalizeDecimalString(raw: number | string): string {
  const str = String(raw).trim();
  if (!str) return '0';
  if (!/[eE]/.test(str)) return str;
  const match = str.match(/^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/);
  if (!match) return '0';
  const sign = match[1] === '-' ? '-' : '';
  const digits = match[2] + (match[3] ?? '');
  const exp = Number(match[4]) - (match[3]?.length ?? 0);
  if (exp >= 0) return `${sign}${digits}${'0'.repeat(exp)}`;
  const splitIdx = digits.length + exp;
  if (splitIdx <= 0) return `${sign}0.${'0'.repeat(-splitIdx)}${digits}`;
  return `${sign}${digits.slice(0, splitIdx)}.${digits.slice(splitIdx)}`;
}

/** Mengonversi nilai desimal ke integer terskala 10^6 secara eksak tanpa float. */
function parseToMicros(value: number | string): bigint {
  const normalized = normalizeDecimalString(value);
  const match = normalized.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new CalculationValidationError(`Nilai numerik tidak valid: '${String(value)}'.`);
  }
  const negative = match[1] === '-';
  const intPart = BigInt(match[2]);
  const rawFrac = match[3] ?? '';
  const fracPadded = rawFrac.slice(0, MICRO_SCALE).padEnd(MICRO_SCALE, '0');
  let micros = intPart * MICRO_FACTOR + BigInt(fracPadded);
  if (rawFrac.length > MICRO_SCALE && Number(rawFrac[MICRO_SCALE]) >= 5) {
    micros += ONE;
  }
  return negative ? -micros : micros;
}

/** Pembagian BigInt dengan pembulatan Round-Half-Up (half away from zero). */
function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= ZERO) {
    throw new CalculationValidationError('Pembagi kalkulasi harus bernilai positif.');
  }
  const negative = numerator < ZERO;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const rounded = remainder * TWO >= denominator ? quotient + ONE : quotient;
  return negative ? -rounded : rounded;
}

/** Format nilai sen (BigInt skala 10^2) menjadi string 2 desimal eksak, mis. 19425000 -> "194250.00". */
function formatCents(cents: bigint): string {
  const negative = cents < ZERO;
  const abs = negative ? -cents : cents;
  const whole = abs / HUNDRED;
  const frac = (abs % HUNDRED).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

function roundToCents(value: number | string): bigint {
  return roundHalfUpDiv(parseToMicros(value), MICRO_TO_CENTS_DIVISOR);
}

/**
 * Membulatkan angka secara matematis (Round-Half-Up) ke 2 tempat desimal tanpa error float IEEE-754.
 */
export function roundHalfUp(value: number | string): number {
  return Number(formatCents(roundToCents(value)));
}

/**
 * Format nilai ke representasi string 2 desimal standar finansial.
 * Contoh: 194250 -> "194250.00"
 */
export function formatFinancialDecimal(value: number | string): string {
  return formatCents(roundToCents(value));
}

/**
 * Menghitung rincian per baris item: subtotal, diskon baris, PPN, dan total baris (pure BigInt).
 */
export function calculateLineItem(
  quantity: number,
  unitPrice: number | string,
  discountAmount: number | string = 0,
  taxRate: number | string = 0
) {
  const qtyMicros = parseToMicros(quantity);
  const priceMicros = parseToMicros(unitPrice);
  const discountMicros = parseToMicros(discountAmount);
  const taxRateMicros = parseToMicros(taxRate);

  if (qtyMicros <= ZERO) {
    throw new CalculationValidationError('Kuantitas item harus lebih besar dari 0.');
  }
  if (priceMicros < ZERO) {
    throw new CalculationValidationError('Harga satuan tidak boleh bernilai negatif.');
  }
  if (discountMicros < ZERO) {
    throw new CalculationValidationError('Diskon item tidak boleh bernilai negatif.');
  }
  if (taxRateMicros < ZERO || taxRateMicros > HUNDRED * MICRO_FACTOR) {
    throw new CalculationValidationError('Tarif pajak harus berada di antara 0% dan 100%.');
  }

  const unitPriceCents = roundHalfUpDiv(priceMicros, MICRO_TO_CENTS_DIVISOR);
  const subtotalCents = roundHalfUpDiv(qtyMicros * priceMicros, PRODUCT_TO_CENTS_DIVISOR);
  const requestedDiscountCents = roundHalfUpDiv(discountMicros, MICRO_TO_CENTS_DIVISOR);
  const discountCents = requestedDiscountCents > subtotalCents ? subtotalCents : requestedDiscountCents;
  const netCents = subtotalCents - discountCents;
  const taxCents = roundHalfUpDiv(netCents * taxRateMicros, HUNDRED * MICRO_FACTOR);
  const totalCents = netCents + taxCents;
  const taxRateCents = roundHalfUpDiv(taxRateMicros, MICRO_TO_CENTS_DIVISOR);

  const formatted: FormattedLineAmounts = {
    unit_price: formatCents(unitPriceCents),
    discount_amount: formatCents(discountCents),
    tax_rate: formatCents(taxRateCents),
    subtotal: formatCents(subtotalCents),
    net_amount: formatCents(netCents),
    tax_amount: formatCents(taxCents),
    total_amount: formatCents(totalCents),
  };

  return {
    quantity,
    unit_price: Number(formatted.unit_price),
    discount_amount: Number(formatted.discount_amount),
    tax_rate: Number(formatted.tax_rate),
    subtotal: Number(formatted.subtotal),
    net_amount: Number(formatted.net_amount),
    tax_amount: Number(formatted.tax_amount),
    total_amount: Number(formatted.total_amount),
    cents: { subtotalCents, discountCents, netCents, taxCents, totalCents },
    formatted,
  };
}

/**
 * Menghitung akumulasi seluruh item dokumen (penawaran/invoice) berbasis BigInt eksak.
 */
export function calculateQuotationTotals<T extends CalculationLineItemInput>(
  items: T[],
  documentDiscount: number | string = 0
): CalculationSummary<T> {
  if (!items || items.length === 0) {
    throw new EmptyItemsCalculationError();
  }

  const docDiscountMicros = parseToMicros(documentDiscount);
  if (docDiscountMicros < ZERO) {
    throw new CalculationValidationError('Diskon dokumen tidak boleh bernilai negatif.');
  }

  let subtotalCents = ZERO;
  let totalLineDiscountCents = ZERO;
  let totalTaxCents = ZERO;
  let totalNetCents = ZERO;

  const calculatedItems = items.map((item) => {
    const line = calculateLineItem(
      item.quantity,
      item.unit_price,
      item.discount_amount ?? 0,
      item.tax_rate ?? 0
    );

    subtotalCents += line.cents.subtotalCents;
    totalLineDiscountCents += line.cents.discountCents;
    totalTaxCents += line.cents.taxCents;
    totalNetCents += line.cents.netCents;

    return {
      ...item,
      quantity: line.quantity,
      unit_price: line.unit_price,
      discount_amount: line.discount_amount,
      tax_rate: line.tax_rate,
      subtotal: line.subtotal,
      tax_amount: line.tax_amount,
      total_amount: line.total_amount,
      formatted: line.formatted,
    };
  });

  const beforeDocDiscountCents = totalNetCents + totalTaxCents;
  const rawDocDiscountCents = roundHalfUpDiv(docDiscountMicros, MICRO_TO_CENTS_DIVISOR);
  const docDiscountCents =
    rawDocDiscountCents > beforeDocDiscountCents ? beforeDocDiscountCents : rawDocDiscountCents;
  const grandTotalCents = beforeDocDiscountCents - docDiscountCents;

  const formatted = {
    subtotal: formatCents(subtotalCents),
    total_discount: formatCents(totalLineDiscountCents),
    tax_total: formatCents(totalTaxCents),
    document_discount: formatCents(docDiscountCents),
    grand_total: formatCents(grandTotalCents),
  };

  return {
    items: calculatedItems,
    calculatedItems,
    subtotal: Number(formatted.subtotal),
    total_discount: Number(formatted.total_discount),
    discount_amount: Number(formatted.total_discount),
    tax_total: Number(formatted.tax_total),
    tax_amount: Number(formatted.tax_total),
    document_discount: Number(formatted.document_discount),
    grand_total: Number(formatted.grand_total),
    total_amount: Number(formatted.grand_total),
    formatted,
  };
}
