import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";

describe("Feature Flag: Halaman Invoice & Order (PRD v4.2)", () => {
  it("terbuka secara default saat variabel environment tidak diset atau bernilai true", () => {
    assert.equal(isInvoiceOrderEnabled(undefined), true);
    assert.equal(isInvoiceOrderEnabled(""), true);
    assert.equal(isInvoiceOrderEnabled("true"), true);
    assert.equal(isInvoiceOrderEnabled(" TRUE "), true);
  });

  it("hanya terkunci jika NEXT_PUBLIC_ENABLE_INVOICE_ORDER secara eksplisit bernilai false", () => {
    assert.equal(isInvoiceOrderEnabled("false"), false);
    assert.equal(isInvoiceOrderEnabled(" FALSE "), false);
  });
});
