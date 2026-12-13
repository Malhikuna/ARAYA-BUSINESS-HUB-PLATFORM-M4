import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPaginationRange,
  getEllipsisJumpTarget,
  parseJumpPageInput,
} from "@/lib/pagination-helpers";

describe("Pagination Smart Ellipsis & Jump-to-Page Helpers", () => {
  it("menampilkan seluruh nomor tanpa elipsis ketika total halaman <= 7", () => {
    assert.deepEqual(buildPaginationRange(1, 1), [1]);
    assert.deepEqual(buildPaginationRange(2, 5), [1, 2, 3, 4, 5]);
    assert.deepEqual(buildPaginationRange(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  });

  it("meringkas 15 halaman menjadi selalu 7 token stabil tanpa menyembunyikan 1 angka saja", () => {
    assert.deepEqual(buildPaginationRange(1, 15), [1, 2, 3, 4, 5, "ellipsis-right", 15]);
    assert.deepEqual(buildPaginationRange(4, 15), [1, 2, 3, 4, 5, "ellipsis-right", 15]);
    assert.deepEqual(buildPaginationRange(5, 15), [1, "ellipsis-left", 4, 5, 6, "ellipsis-right", 15]);
    assert.deepEqual(buildPaginationRange(7, 15), [1, "ellipsis-left", 6, 7, 8, "ellipsis-right", 15]);
    assert.deepEqual(buildPaginationRange(12, 15), [1, "ellipsis-left", 11, 12, 13, 14, 15]);
    assert.deepEqual(buildPaginationRange(15, 15), [1, "ellipsis-left", 11, 12, 13, 14, 15]);
  });

  it("mem-parsing dan melakukan clamp input Jump-to-Page secara aman", () => {
    assert.equal(parseJumpPageInput("", 15), null);
    assert.equal(parseJumpPageInput("abc", 15), null);
    assert.equal(parseJumpPageInput("0", 15), 1);
    assert.equal(parseJumpPageInput("12", 15), 12);
    assert.equal(parseJumpPageInput("99", 15), 15);
  });

  it("menghitung lompatan elipsis +-5 halaman tetap dalam rentang 1..totalPages", () => {
    assert.equal(getEllipsisJumpTarget("ellipsis-right", 2, 15), 7);
    assert.equal(getEllipsisJumpTarget("ellipsis-right", 13, 15), 15);
    assert.equal(getEllipsisJumpTarget("ellipsis-left", 10, 15), 5);
    assert.equal(getEllipsisJumpTarget("ellipsis-left", 3, 15), 1);
  });
});
