import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  countPhoneDigits,
  formatIndonesianPhoneInput,
  getPhoneLookupVariants,
  normalizeInitialIndonesianPhone,
  toCanonicalIndonesianPhone,
  validateIndonesianPhone,
} from "@/lib/phone-format";
import { validateCustomerInput, CustomerValidationError } from "@/lib/services/customer.service";

const sanitizePhoneForApi = (phone: string): string => phone.trim().replace(/\s+/g, "");

describe("Format & Validasi Nomor Telepon Indonesia (+62, 10–14 digit)", () => {
  it("langsung memunculkan +62 saat user mengetik 1 digit pertama yaitu angka 8", () => {
    const res = formatIndonesianPhoneInput("8", "");
    assert.equal(res.value, "+62 8");
    assert.equal(res.hint, null);
    assert.equal(countPhoneDigits(res.value), 3);
  });

  it("menolak angka 0 dan digit selain 8 di awal input agar tidak muncul", () => {
    const zero = formatIndonesianPhoneInput("0", "");
    assert.equal(zero.value, "");
    assert.ok(zero.hint?.includes("0"));

    for (const digit of ["1", "2", "3", "4", "5", "6", "7", "9"]) {
      const invalid = formatIndonesianPhoneInput(digit, "");
      assert.equal(invalid.value, "");
      assert.ok(invalid.hint?.includes("8"));
    }

    // Kasus bug screenshot QA: angka acak 20 digit tidak diawali 8
    const random20 = formatIndonesianPhoneInput("65654645646546546546", "");
    assert.equal(random20.value, "");
    assert.ok(random20.hint?.includes("8"));

    // Huruf dan simbol ditolak
    const letter = formatIndonesianPhoneInput("abc", "");
    assert.equal(letter.value, "");
    assert.ok(letter.hint);
  });

  it("menormalisasi paste dari berbagai format (08..., 628..., +62 08..., +62 62 8...) ke +62 8...", () => {
    assert.equal(formatIndonesianPhoneInput("081234567890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("0812-3456-7890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("6281234567890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("+6281234567890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("+62 0812 3456 7890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("+62 62 812 3456 7890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("006281234567890").value, "+62 812 3456 7890");
    assert.equal(formatIndonesianPhoneInput("02112345678").value, "");
  });

  it("membatasi maksimal 14 digit (termasuk 62) dan mengizinkan backspace penuh hingga kosong", () => {
    const capped = formatIndonesianPhoneInput("0812345678901999", "");
    assert.equal(capped.value, "+62 812 3456 78901");
    assert.equal(countPhoneDigits(capped.value), 14);
    assert.ok(capped.hint?.includes("14 digit"));

    // Backspace dari "+62 8" ke "+62 " mengosongkan field dengan mulus
    assert.equal(formatIndonesianPhoneInput("+62 ", "+62 8").value, "");
    assert.equal(formatIndonesianPhoneInput("+62", "+62 8").value, "");
    assert.equal(formatIndonesianPhoneInput("+6", "+62 8").value, "");

    // Lindungi digit awal 8 dan prefix +62 saat mengedit di tengah
    const deletedEight = formatIndonesianPhoneInput("+62 12", "+62 812");
    assert.equal(deletedEight.value, "+62 812");
    assert.ok(deletedEight.hint?.includes("8"));

    const typedBeforePlus = formatIndonesianPhoneInput("5+62 812", "+62 812");
    assert.equal(typedBeforePlus.value, "+62 812");
    assert.ok(typedBeforePlus.hint);
  });

  it("memvalidasi detail panjang 10–14 digit, kode operator 81–89, dan pola angka berulang", () => {
    // Valid batas bawah (10 digit), umum (13 digit), dan batas atas (14 digit)
    assert.equal(validateIndonesianPhone("+62 812 3456 7"), null);
    assert.equal(validateIndonesianPhone("+62 812 3456 7890"), null);
    assert.equal(validateIndonesianPhone("+62 812 3456 78901"), null);

    // Invalid: kosong, <10 digit, >14 digit, +62 80..., angka berulang, non-+62
    assert.ok(validateIndonesianPhone("")?.includes("Isi nomor"));
    assert.ok(validateIndonesianPhone("+62 812 3456")?.includes("minimal 10 digit"));
    assert.ok(validateIndonesianPhone("+62 812 3456 789012")?.includes("maksimal 14 digit"));
    assert.ok(validateIndonesianPhone("+62 801 2345 678")?.includes("+62 80"));
    assert.ok(validateIndonesianPhone("+62 888 8888 8888")?.includes("berulang"));
    assert.ok(validateIndonesianPhone("+62 811 1111 1111")?.includes("berulang"));
    assert.ok(validateIndonesianPhone("081234567890")?.includes("+62"));
    assert.ok(validateIndonesianPhone("65654645646546546546")?.includes("+62"));
  });

  it("menormalisasi data lama 08... untuk form edit serta selaras dengan sanitizePhoneForApi & backend", () => {
    const initialFormatted = normalizeInitialIndonesianPhone("081234567890");
    assert.equal(initialFormatted, "+62 812 3456 7890");

    const apiPhone = sanitizePhoneForApi(initialFormatted);
    assert.equal(apiPhone, "+6281234567890");

    const validated = validateCustomerInput({
      name: "PT Nusantara Jaya",
      email: "halo@nusantarajaya.co.id",
      phone: apiPhone,
      address: "Jl. Asia Afrika No. 10, Bandung",
    });
    assert.equal(validated.phone, "+6281234567890");

    // Normalisasi kanonis lintas format (M5 -> +628...) mencegah duplikat upsert pelanggan
    assert.equal(toCanonicalIndonesianPhone("0812-3456-7890"), "+6281234567890");
    assert.equal(toCanonicalIndonesianPhone("+62 812 3456 7890"), "+6281234567890");
    assert.equal(toCanonicalIndonesianPhone("6281234567890"), "+6281234567890");

    // Cek varian lookup duplikasi lintas format (termasuk 628... dan format ber-strip)
    const variants = getPhoneLookupVariants("+62 812-3456-7890");
    assert.ok(variants.includes("+6281234567890"));
    assert.ok(variants.includes("6281234567890"));
    assert.ok(variants.includes("081234567890"));

    // Backend menegakkan format tunggal +62 (10-14 digit termasuk kode negara 62) selaras dengan FE
    assert.throws(
      () =>
        validateCustomerInput({
          name: "PT Uji Panjang",
          email: "uji@contoh.co.id",
          phone: "+628123",
        }),
      (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes("minimal 10 digit"),
    );

    assert.throws(
      () =>
        validateCustomerInput({
          name: "PT Uji Maksimal",
          email: "uji2@contoh.co.id",
          phone: "+6281234567890123",
        }),
      (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes("maksimal 14 digit"),
    );

    assert.throws(
      () =>
        validateCustomerInput({
          name: "PT Uji Prefix",
          email: "uji3@contoh.co.id",
          phone: "656546456465",
        }),
      (err: unknown) => err instanceof CustomerValidationError && err.fields.phone.includes("+62"),
    );
  });
});
