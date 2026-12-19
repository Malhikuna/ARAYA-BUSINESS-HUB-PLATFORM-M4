import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_M3_PARTNER_GUARD_SCRIPT_URL,
  M3_PARTNER_GUARD_SCRIPT_URL,
  AUTH_SESSION_TOKEN_KEY,
  LEGACY_ACCESS_TOKEN_KEY,
  extractTokenFromAuthSessionValue,
  readAuthSessionCookie,
  getAuthSessionToken,
  syncAuthSessionToken,
  ensureAuthSessionSynced,
  clearAuthSessionToken,
} from "@/lib/auth/auth-session";
import { resolveClientBearerHeader } from "@/lib/auth/client-auth-header";

function createMemoryStorage(initial?: Record<string, string>) {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    store,
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

describe("Integrasi FE M3 Partner Guard & Sinkronisasi auth_session (Issue #115)", () => {
  it("memasang tag script guard.js M3 dengan atribut defer pada root layout", () => {
    assert.equal(
      DEFAULT_M3_PARTNER_GUARD_SCRIPT_URL,
      "https://araya-business-hub-m3.vercel.app/static/partners/guard.js"
    );
    assert.equal(M3_PARTNER_GUARD_SCRIPT_URL, DEFAULT_M3_PARTNER_GUARD_SCRIPT_URL);

    const layoutPath = path.resolve(process.cwd(), "src/app/layout.tsx");
    const layoutSource = fs.readFileSync(layoutPath, "utf8");
    assert.ok(layoutSource.includes("M3_PARTNER_GUARD_SCRIPT_URL"));
    assert.ok(/<script\s+src=\{M3_PARTNER_GUARD_SCRIPT_URL\}\s+defer\s*\/>/.test(layoutSource));
  });

  it("mengekstrak token JWT dari berbagai format auth_session dan fail-open pada input rusak", () => {
    assert.equal(extractTokenFromAuthSessionValue("eyJ.abc.def"), "eyJ.abc.def");
    assert.equal(extractTokenFromAuthSessionValue("Bearer eyJ.abc.def"), "eyJ.abc.def");
    assert.equal(
      extractTokenFromAuthSessionValue(encodeURIComponent("Bearer eyJ.enc.tok")),
      "eyJ.enc.tok"
    );
    assert.equal(
      extractTokenFromAuthSessionValue(JSON.stringify({ access_token: "eyJ.json.access" })),
      "eyJ.json.access"
    );
    assert.equal(
      extractTokenFromAuthSessionValue(JSON.stringify({ token: "Bearer eyJ.json.token" })),
      "eyJ.json.token"
    );
    assert.equal(extractTokenFromAuthSessionValue("{invalid-json"), null);
    assert.equal(extractTokenFromAuthSessionValue("   "), null);
    assert.equal(extractTokenFromAuthSessionValue(null), null);
  });

  it("membaca cookie persis auth_session tanpa tertukar dengan araya_auth_session", () => {
    const cookieHeader =
      "araya_auth_session=%7B%22role%22%3A%22partner%22%7D; auth_session=Bearer%20eyJ.cookie.jwt; theme=light";
    assert.equal(readAuthSessionCookie(cookieHeader), "eyJ.cookie.jwt");
    assert.equal(readAuthSessionCookie("araya_auth_session=abc; foo=bar"), null);
  });

  it("memprioritaskan localStorage.auth_session > cookie auth_session > localStorage.araya_access_token & terhubung ke Bearer header", () => {
    const storageAuthFirst = createMemoryStorage({
      [AUTH_SESSION_TOKEN_KEY]: "eyJ.from.auth_session",
      [LEGACY_ACCESS_TOKEN_KEY]: "eyJ.from.legacy",
    });
    assert.equal(
      getAuthSessionToken({
        storage: storageAuthFirst,
        cookieString: "auth_session=eyJ.from.cookie",
      }),
      "eyJ.from.auth_session"
    );

    const storageLegacyOnly = createMemoryStorage({
      [LEGACY_ACCESS_TOKEN_KEY]: "eyJ.from.legacy",
    });
    assert.equal(
      getAuthSessionToken({
        storage: storageLegacyOnly,
        cookieString: "auth_session=eyJ.from.cookie",
      }),
      "eyJ.from.cookie"
    );
    assert.equal(
      getAuthSessionToken({ storage: storageLegacyOnly, cookieString: "" }),
      "eyJ.from.legacy"
    );

    // Fail-open bila storage melempar exception
    const brokenStorage = {
      getItem() {
        throw new Error("Storage blocked");
      },
    };
    assert.equal(
      getAuthSessionToken({ storage: brokenStorage, cookieString: "auth_session=eyJ.cookie.ok" }),
      "eyJ.cookie.ok"
    );

    assert.equal(
      resolveClientBearerHeader({ storedToken: "eyJ.client.bearer" }),
      "Bearer eyJ.client.bearer"
    );
  });

  it("menyinkronkan token asli ke localStorage + cookie non-HttpOnly auth_session, menolak mock-*, dan membersihkan saat clear", () => {
    const cookiesWritten: string[] = [];
    const storage = createMemoryStorage();

    // Token simulasi lokal (mock-*) tidak boleh ditulis ke auth_session
    const rejectedMock = syncAuthSessionToken("mock-partner-token", {
      storage,
      writeCookie: (val) => cookiesWritten.push(val),
    });
    assert.equal(rejectedMock, false);
    assert.equal(storage.store.size, 0);
    assert.equal(cookiesWritten.length, 0);

    // Token M1 asli tersinkron ke localStorage & cookie non-HttpOnly tanpa atribut HttpOnly
    const legacyOnlyStorage = createMemoryStorage({
      [LEGACY_ACCESS_TOKEN_KEY]: "eyJ.real.m1.jwt",
    });
    const synced = ensureAuthSessionSynced({
      storage: legacyOnlyStorage,
      cookieString: "",
      writeCookie: (val) => cookiesWritten.push(val),
      isSecure: false,
    });
    assert.equal(synced, "eyJ.real.m1.jwt");
    assert.equal(legacyOnlyStorage.getItem(AUTH_SESSION_TOKEN_KEY), "eyJ.real.m1.jwt");
    assert.equal(legacyOnlyStorage.getItem(LEGACY_ACCESS_TOKEN_KEY), "eyJ.real.m1.jwt");
    assert.equal(cookiesWritten.length, 1);
    assert.ok(cookiesWritten[0].startsWith("auth_session=eyJ.real.m1.jwt; Path=/; SameSite=Lax; Max-Age="));
    assert.equal(/httponly/i.test(cookiesWritten[0]), false);

    clearAuthSessionToken({
      storage: legacyOnlyStorage,
      writeCookie: (val) => cookiesWritten.push(val),
      isSecure: false,
    });
    assert.equal(legacyOnlyStorage.getItem(AUTH_SESSION_TOKEN_KEY), null);
    assert.equal(legacyOnlyStorage.getItem(LEGACY_ACCESS_TOKEN_KEY), null);
    assert.ok(cookiesWritten[1].includes("auth_session=; Path=/; SameSite=Lax; Max-Age=0"));
  });
});
