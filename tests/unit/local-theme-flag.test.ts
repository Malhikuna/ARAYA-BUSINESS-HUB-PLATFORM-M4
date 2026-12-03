import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isLocalThemeToggleEnabled } from "@/lib/feature-flags";

describe("Kunci Fitur Dark/Light Mode Lokal (khusus dev + .env.local + branch test/*)", () => {
  it("hanya aktif jika NODE_ENV=development, flag env true, dan branch diawali test/", () => {
    assert.equal(isLocalThemeToggleEnabled("true", "test/qa-m4-frontend-preview", "development"), true);
    assert.equal(isLocalThemeToggleEnabled("true", "test/local-preview", "development"), true);
  });

  it("terkunci mati di branch develop, main, feature/*, atau tanpa nama branch", () => {
    assert.equal(isLocalThemeToggleEnabled("true", "develop", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("true", "main", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("true", "feature/m4-us1", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("true", "", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("true", undefined, "development"), false);
  });

  it("terkunci mati jika flag .env.local tidak aktif atau berjalan di mode production", () => {
    assert.equal(isLocalThemeToggleEnabled(undefined, "test/qa-m4-frontend-preview", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("false", "test/qa-m4-frontend-preview", "development"), false);
    assert.equal(isLocalThemeToggleEnabled("true", "test/qa-m4-frontend-preview", "production"), false);
    assert.equal(isLocalThemeToggleEnabled("true", "test/qa-m4-frontend-preview", "test"), false);
  });
});
