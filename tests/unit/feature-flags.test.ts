import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isInvoiceOrderEnabled } from "@/lib/feature-flags";

describe("Feature Flag: Kunci Halaman Invoice & Order (Coming Soon)", () => {
  it("terkunci secara default ketika variabel environment tidak diset atau bernilai selain true", () => {
    assert.equal(isInvoiceOrderEnabled(undefined), false);
    assert.equal(isInvoiceOrderEnabled(""), false);
    assert.equal(isInvoiceOrderEnabled("false"), false);
    assert.equal(isInvoiceOrderEnabled("1"), false);
  });

  it("terbuka hanya ketika NEXT_PUBLIC_ENABLE_INVOICE_ORDER bernilai true", () => {
    assert.equal(isInvoiceOrderEnabled("true"), true);
    assert.equal(isInvoiceOrderEnabled(" TRUE "), true);
  });
});
