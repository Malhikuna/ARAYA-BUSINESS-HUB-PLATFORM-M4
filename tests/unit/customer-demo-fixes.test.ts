import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getCustomerPartnerInfo } from "@/lib/auth/dev-role";
import {
  initialCustomers,
  sanitizePhoneForApi,
} from "@/lib/data/mock-customers";
import { validateCustomerInput } from "@/lib/services/customer.service";
import { parseCustomerApiError, validateCustomerName } from "@/lib/customer-api-error";

describe("Pelanggan Demo Fixes: Kepemilikan Partner, Sanitasi WA & Sumber v4.1", () => {
  it("mempertahankan kepemilikan Partner Jasa untuk pelanggan baru dengan nama apa pun", () => {
    const newServiceCustomer = getCustomerPartnerInfo({
      id: "uuid-new-1",
      name: "PT Nusantara Abadi",
      phone: "081234567899",
      partnerRole: "PARTNER_SERVICE",
    });
    assert.equal(newServiceCustomer.partnerRole, "PARTNER_SERVICE");
    assert.equal(newServiceCustomer.partnerType, "Jasa");

    const newProductCustomer = getCustomerPartnerInfo({
      id: "uuid-new-2",
      name: "CV Karya Mandiri Cabang Retail",
      phone: "081299998888",
      partnerRole: "PARTNER_PRODUCT",
    });
    assert.equal(newProductCustomer.partnerRole, "PARTNER_PRODUCT");
    assert.equal(newProductCustomer.partnerType, "Produk");

    // Fallback berbasis nama tetap bekerja untuk data lama tanpa partnerRole
    assert.equal(getCustomerPartnerInfo("CV Karya Mandiri").partnerRole, "PARTNER_SERVICE");
    assert.equal(getCustomerPartnerInfo("PT Maju Bersama").partnerRole, "PARTNER_PRODUCT");
  });

  it("menghapus spasi pada nomor WhatsApp agar lolos validasi backend customer.service.ts", () => {
    const sanitizedLocal = sanitizePhoneForApi(" 0812 3456 7890 ");
    assert.equal(sanitizedLocal, "081234567890");

    const sanitizedIntl = sanitizePhoneForApi("+62 812-3456 7890");
    assert.equal(sanitizedIntl, "+62812-34567890");

    const valid = validateCustomerInput({
      name: "PT Nusantara Abadi",
      email: "halo@nusantara.co.id",
      phone: sanitizedIntl,
      address: "Jl. Braga No. 10, Bandung",
    });
    assert.equal(valid.phone, "+6281234567890");
  });

  it("tidak lagi memakai label sumber v4.0 'Akun customer' pada data awal pelanggan", () => {
    for (const cust of initialCustomers) {
      assert.notEqual(String(cust.source), "Akun customer");
    }
    const serviceSeed = initialCustomers.find((c) => c.partnerRole === "PARTNER_SERVICE");
    assert.ok(serviceSeed);
    assert.equal(serviceSeed.source, "Permintaan jasa");
  });

  it("menyelaraskan validasi nama pelanggan FE dengan BE (BR-04) & memetakan error partner_id", () => {
    assert.ok(validateCustomerName("")?.includes("Isi nama"));
    assert.ok(validateCustomerName("AB")?.includes("minimal 3"));
    assert.ok(validateCustomerName("123456")?.includes("angka"));
    assert.ok(validateCustomerName("---!")?.includes("huruf"));
    assert.equal(validateCustomerName("PT Maju Bersama"), null);

    const parsedPartnerErr = parseCustomerApiError(422, {
      success: false,
      error: {
        code: "UNPROCESSABLE_ENTITY",
        message: "Partner pemilik tidak ditemukan.",
        fields: { partner_id: "Field partner_id wajib diisi." },
      },
    });
    assert.equal(parsedPartnerErr.field, "partnerId");
    assert.equal(parsedPartnerErr.error, "Field partner_id wajib diisi.");
  });
});
