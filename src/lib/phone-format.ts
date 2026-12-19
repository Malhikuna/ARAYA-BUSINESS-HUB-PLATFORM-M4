export const ID_COUNTRY_CODE = "62";
export const ID_COUNTRY_PREFIX = "+62";
export const MIN_PHONE_DIGITS = 10;
export const MAX_PHONE_DIGITS = 14;

const MAX_SUBSCRIBER_DIGITS = MAX_PHONE_DIGITS - ID_COUNTRY_CODE.length;

export interface PhoneInputResult {
  value: string;
  hint: string | null;
}

/** Menghitung jumlah digit angka pada nomor telepon (termasuk kode negara 62). */
export function countPhoneDigits(value: string): number {
  return value.replace(/\D/g, "").length;
}

/** Memformat digit pelanggan setelah +62 menjadi tampilan rapi, mis. "81234567890" -> "+62 812 3456 7890". */
function formatSubscriberDigits(subscriber: string): string {
  if (!subscriber) return "";
  const capped = subscriber.slice(0, MAX_SUBSCRIBER_DIGITS);
  const part1 = capped.slice(0, 3);
  const part2 = capped.slice(3, 7);
  const part3 = capped.slice(7);
  const grouped = [part1, part2, part3].filter(Boolean).join(" ");
  return `${ID_COUNTRY_PREFIX} ${grouped}`;
}

/** Menghasilkan variasi format nomor (+628..., 628..., 08...) untuk cek duplikasi lintas format (U-03). */
export function getPhoneLookupVariants(phone: string): string[] {
  const trimmed = phone.trim();
  const compact = trimmed.replace(/[\s-]+/g, "");
  const digits = compact.replace(/\D/g, "");
  const variants = new Set<string>([trimmed, compact]);

  if (digits.startsWith("628")) {
    variants.add(digits);
    variants.add(`+${digits}`);
    variants.add(`0${digits.slice(2)}`);
  } else if (digits.startsWith("08")) {
    variants.add(digits);
    variants.add(`62${digits.slice(1)}`);
    variants.add(`+62${digits.slice(1)}`);
  } else if (digits) {
    variants.add(digits);
    if (compact.startsWith("+")) variants.add(`+${digits}`);
  }

  return Array.from(variants).filter(Boolean);
}

/** Menormalisasi nomor WhatsApp masuk (08..., 628..., +62 8...) ke format kanonis tunggal "+628..." (PRD Bab 4.5 #2). */
export function toCanonicalIndonesianPhone(phone: string): string {
  const trimmed = phone.trim();
  const compact = trimmed.replace(/[\s-]+/g, "");
  const digits = compact.replace(/\D/g, "");
  if (digits.startsWith("628")) return `+${digits}`;
  if (digits.startsWith("08")) return `+62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `+62${digits}`;
  return compact || trimmed;
}

/**
 * Memformat input real-time nomor WhatsApp Indonesia ke satu format baku `+62 8...`.
 * - Begitu mengetik angka `8`, prefix `+62 ` langsung muncul otomatis.
 * - Mengetik `0` atau digit selain `8` di awal langsung ditolak (tidak muncul).
 * - Paste format `08...`, `628...`, `+628...`, atau `+62 08...` dinormalisasi ke `+62 8...`.
 * - Total digit dibatasi maksimal 14 digit (termasuk `62`).
 */
export function formatIndonesianPhoneInput(rawInput: string, previousValue = ""): PhoneInputResult {
  const trimmed = rawInput.trim();
  if (!trimmed) return { value: "", hint: null };

  const hadPrefix = previousValue.startsWith(`${ID_COUNTRY_PREFIX} `);

  // Izinkan penghapusan penuh saat user menekan backspace sampai tersisa prefix saja
  if (hadPrefix && (trimmed === "+" || trimmed === "+6" || trimmed === "+62" || trimmed === "6" || trimmed === "62")) {
    return { value: "", hint: null };
  }

  // Lindungi prefix "+62" jika user tidak sengaja mengetik sebelum "+" atau mengedit di dalam "+62"
  if (hadPrefix && rawInput.includes(ID_COUNTRY_PREFIX) && !trimmed.startsWith(ID_COUNTRY_PREFIX)) {
    return { value: previousValue, hint: "Ketik lanjutan angka setelah kode negara +62." };
  }
  if (hadPrefix && trimmed.startsWith("+") && !trimmed.startsWith(ID_COUNTRY_PREFIX) && trimmed.length >= 4) {
    return { value: previousValue, hint: "Kode negara dikunci pada format +62." };
  }

  const hasDisallowedChars = /[a-zA-Z]|[^+0-9\s-]/.test(rawInput);
  const digits = rawInput.replace(/\D/g, "");

  if (!digits) {
    if (trimmed === "+") {
      return { value: "", hint: "Kode negara +62 muncul otomatis; langsung ketik mulai dari angka 8." };
    }
    return { value: "", hint: "Nomor telepon hanya boleh berisi angka, dimulai dari angka 8." };
  }

  const hasPrefixInRaw = trimmed.startsWith(ID_COUNTRY_PREFIX);
  let subscriber = "";
  let hint: string | null = hasDisallowedChars ? "Hanya angka yang diperbolehkan pada nomor telepon." : null;

  if (hasPrefixInRaw) {
    let rest = digits.slice(ID_COUNTRY_CODE.length);
    // Hilangkan kode 62 ganda jika hasil paste
    while (rest.startsWith(`${ID_COUNTRY_CODE}8`) || rest.startsWith(`${ID_COUNTRY_CODE}0`)) {
      rest = rest.slice(ID_COUNTRY_CODE.length);
    }
    if (rest.startsWith("0")) {
      const stripped = rest.replace(/^0+/, "");
      if (stripped.startsWith("8")) {
        subscriber = stripped;
        hint = hadPrefix
          ? "Angka 0 setelah +62 tidak diperbolehkan; nomor langsung diawali angka 8."
          : "Angka 0 setelah +62 otomatis dihapus.";
      } else {
        return {
          value: hadPrefix ? previousValue : "",
          hint: "Angka 0 setelah +62 tidak diperbolehkan; nomor langsung diawali angka 8.",
        };
      }
    } else if (!rest) {
      return { value: "", hint: null };
    } else if (!rest.startsWith("8")) {
      return {
        value: hadPrefix ? previousValue : "",
        hint: "Digit pertama setelah +62 harus angka 8.",
      };
    } else {
      subscriber = rest;
    }
  } else if (digits.startsWith("0")) {
    const withoutZero = digits.replace(/^0+/, "");
    if (!withoutZero) {
      return {
        value: "",
        hint: "Tidak perlu angka 0 di awal; langsung mulai dari angka 8 (kode +62 muncul otomatis).",
      };
    }
    if (withoutZero.startsWith("8")) {
      subscriber = withoutZero;
    } else if (withoutZero.startsWith(`${ID_COUNTRY_CODE}8`)) {
      subscriber = withoutZero.slice(ID_COUNTRY_CODE.length);
    } else {
      return {
        value: "",
        hint: "Nomor telepon/WhatsApp Indonesia harus diawali angka 8 setelah +62.",
      };
    }
  } else if (digits.startsWith(ID_COUNTRY_CODE)) {
    if (digits === ID_COUNTRY_CODE) {
      return {
        value: "",
        hint: "Kode negara +62 muncul otomatis; langsung ketik mulai dari angka 8.",
      };
    }
    const rest = digits.slice(ID_COUNTRY_CODE.length);
    if (rest.startsWith("0")) {
      const stripped = rest.replace(/^0+/, "");
      if (stripped.startsWith("8")) {
        subscriber = stripped;
        hint = "Angka 0 setelah +62 otomatis dihapus.";
      } else {
        return {
          value: "",
          hint: "Nomor telepon/WhatsApp Indonesia harus diawali angka 8 setelah +62.",
        };
      }
    } else if (rest.startsWith("8")) {
      subscriber = rest;
    } else {
      return {
        value: "",
        hint: "Nomor telepon/WhatsApp Indonesia harus diawali angka 8 (kode +62 muncul otomatis).",
      };
    }
  } else if (digits.startsWith("8")) {
    subscriber = digits;
  } else {
    return {
      value: "",
      hint: "Nomor telepon/WhatsApp Indonesia harus diawali angka 8 (kode +62 muncul otomatis).",
    };
  }

  if (subscriber.length > MAX_SUBSCRIBER_DIGITS) {
    subscriber = subscriber.slice(0, MAX_SUBSCRIBER_DIGITS);
    hint = `Maksimal ${MAX_PHONE_DIGITS} digit (termasuk kode negara +62).`;
  } else if (subscriber.length >= 2 && subscriber[1] === "0") {
    hint = "Digit setelah +62 8 tidak boleh 0 (gunakan kode operator 81–89, misal +62 812).";
  }

  return {
    value: formatSubscriberDigits(subscriber),
    hint,
  };
}

/** Menormalisasi nilai awal nomor telepon (misal data lama 08...) untuk form edit. */
export function normalizeInitialIndonesianPhone(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return "";
  const formatted = formatIndonesianPhoneInput(trimmed).value;
  return formatted || trimmed;
}

/**
 * Validasi detail nomor telepon/WhatsApp Indonesia saat submit form.
 * Mengembalikan pesan error spesifik atau `null` jika valid.
 */
export function validateIndonesianPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Isi nomor telepon / WhatsApp aktif pelanggan.";
  }

  if (/[^+0-9\s-]/.test(trimmed) || (trimmed.includes("+") && !trimmed.startsWith("+"))) {
    return "Nomor telepon hanya boleh berisi angka dengan awalan +62.";
  }

  const digits = trimmed.replace(/\D/g, "");
  if (!trimmed.startsWith(ID_COUNTRY_PREFIX) || !digits.startsWith("628")) {
    return "Nomor telepon/WhatsApp harus menggunakan format +62 dan diawali angka 8 (contoh: +62 812 3456 7890).";
  }

  if (digits.length < MIN_PHONE_DIGITS) {
    return `Nomor telepon minimal ${MIN_PHONE_DIGITS} digit termasuk kode negara 62 (saat ini ${digits.length} digit).`;
  }

  if (digits.length > MAX_PHONE_DIGITS) {
    return `Nomor telepon maksimal ${MAX_PHONE_DIGITS} digit termasuk kode negara 62.`;
  }

  const subscriber = digits.slice(ID_COUNTRY_CODE.length);
  if (subscriber[1] === "0") {
    return "Kode operator setelah +62 8 tidak valid (tidak boleh +62 80, gunakan 81–89).";
  }

  if (/^(.)\1+$/.test(subscriber) || /^8(\d)\1{6,}$/.test(subscriber)) {
    return "Nomor telepon tidak valid (pola angka berulang tidak wajar).";
  }

  return null;
}
