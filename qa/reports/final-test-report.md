# Laporan Akhir Hasil Pengujian Otomatis — Modul 4 (Penawaran & Tagihan Penjualan)

- **Penguji (QA / SDET):** Ahmad Dzaki (`233040111`)
- **Tanggal Laporan:** 19 Desember 2026
- **Tanggal Eksekusi Terverifikasi:** 14 Desember 2026 *(branch `test/qa-m4-frontend-preview`, selaras PRD v4.2)*
- **Lingkungan Pengujian:** `http://localhost:3000` dengan PostgreSQL Docker Lokal (`localhost:5433/araya_business_hub`) — *bukan* Supabase Production.
- **Alat Uji:** Node.js Test Runner (`tsx --test`), Postman / Newman CLI, dan Playwright (`Desktop Chrome` & `Mobile 400px`).

---

## 1. Ringkasan Eksekutif

Seluruh pengujian otomatis Modul 4 (**Unit Test**, **API Regression**, dan **E2E Testing**) dinyatakan **LULUS (0 fail)** sesuai spesifikasi akhir **PRD v4.2**.

| Jenis Pengujian | Perintah | Total Suite / Kasus | Lulus | Gagal | Dilewati / Todo | Durasi | Status |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Unit & Integration Test** | `npm test` | 251 test (82 suites) | **230** | **0** | 21 todo *(TDD prep)* | 26.0s | **LULUS** |
| **API Regression (Newman)** | `npm run test:api` | 17 requests (36 assertions) | **17 / 36** | **0** | 0 | 3.4s | **LULUS** |
| **E2E Playwright** | `npm run test:e2e` | 26 skenario *(Desktop & Mobile)* | **25** | **0** | 1 skipped *(`UI-09` Desktop)* | 51.6s | **LULUS** |

> **Catatan Tambahan (`PR #120` — `PRO-314` / `M4-US2`):** Pada branch `test/pro-314-m4-us2-e2e-flow` (berbasis `develop`), skenario E2E penuh `M4-US2` (prefill jasa-only → Kirim WA `wa.me/62...` → Partner `Tandai disetujui` → konversi Prisma ke Invoice `belum_lunas` + kode lacak 8 digit → idempotensi `409`) juga telah lulus **8/8 passed** (Desktop Chrome & Mobile 400px, 28.4s).

---

## 2. Rincian Hasil Unit & Integration Testing (`npm test`)

Total: **230 pass · 0 fail · 21 todo · 82 suites**

| Kelompok / Suite Utama | Cakupan Pengujian | Status |
| :--- | :--- | :---: |
| **Auth, RBAC & Integrasi M1** | Verifikasi JWT HMAC-SHA256, token expired/palsu (`401`), blokir role Customer & Admin di rute transaksi (`403 BR-03`), klaim `m4.*`, & `X-Service-Key` | **Lulus** |
| **Adapter M3 & Isolasi Partner (`NFR-01`)** | Auto-upsert `partner_profiles`, fallback lokal `T-39`, tolak partner unverified/suspended (`403`), isolasi ketat `partner_id` antar-Partner Produk/Jasa | **Lulus** |
| **Katalog Produk/Jasa (`M4-US1`)** | Validasi Zod, auto-SKU `PRD-`/`SRV-`, sembunyikan SKU Partner Jasa (`TB-06`), batas 50 char/harga 12 digit, satuan manual 12 huruf, ekspor PDF | **Lulus** |
| **Pelanggan (`M4-US1`)** | Format tunggal `+62` (10–14 digit), email opsional, duplikasi `(partner_id, phone)` (`409`), larangan hapus jika punya Order (`400`), ekspor PDF | **Lulus** |
| **Permintaan Jasa & Penawaran (`M4-US2/US3`)** | Simulator M5 (`POST/GET /service-requests`), prefill jasa-only, kalkulasi *Round-Half-Up* non-float (`NFR-04`), PPN 0% v4.2, Kirim WA, `Tandai disetujui` | **Lulus** |
| **Checkout M5, Tracking & Webhook (`NFR-02/03`)** | Checkout `/checkouts` (BR-11 wajib alamat, cek stok), bebas PII & rate-limit `429` pada `/track/[kode]`, verifikasi SHA-512 Midtrans & idempotensi | **Lulus** |
| **Invoice, Order & Dokumentasi API** | Konversi `disetujui` → Invoice `belum_lunas` + kode lacak 8 digit (`BR-08`), transisi `Baru → Diproses → Selesai` (`BR-09`), format WIB, Swagger/OpenAPI 3.0.3 | **Lulus** |

*Catatan: 21 item bertanda `# TODO` adalah placeholder kontrak TDD prep lama (`order-status` & `midtrans-webhook`) yang sudah terverifikasi implementasi aslinya di suite integrasi `batch3-batch5-v42-flow.test.ts` dan `track-webhook-pro56.test.ts`.*

---

## 3. Rincian Hasil API Regression Testing (`npm run test:api`)

- **Koleksi:** `qa/postman/araya-m4-api-regression.postman_collection.json`
- **Environment:** `qa/postman/local.postman_environment.json`
- **Hasil:** **17/17 requests · 36/36 assertions · 0 failed**
- **Performa / Latency:** rata-rata **`115 ms`** (tercepat `8 ms`, terlama `476 ms`, total durasi `3.4 s`)

| Modul / Area | Skenario yang Diuji | Respons Terverifikasi | Status |
| :--- | :--- | :--- | :---: |
| **Dokumentasi & Auth** | OpenAPI JSON, Swagger UI `/api/m4/v1/docs`, tolak tanpa token, profil Admin | `200`, `200`, `401 UNAUTHENTICATED`, `200` | **Lulus** |
| **M4-US1 (Katalog & Pelanggan)** | List produk, auto-SKU `SRV-` (`TB-06`), payload kosong, buat pelanggan `+62`, duplikat `phone` | `200`, `201`, `422 VALIDATION_ERROR`, `201`, `409 Conflict` | **Lulus** |
| **M4-US2 (Penawaran)** | Tolak item kosong, blokir Admin (`BR-03`), list penawaran terpaginasi | `400/422`, `403 FORBIDDEN`, `200` | **Lulus** |
| **M4-US3 (Permintaan Jasa)** | Tolak Partner Produk (`X-Service-Key`), Simulator M5, isolasi list Partner Jasa, buat penawaran `draf` (`PNW-`), blokir duplikat penawaran | `422`, `201 baru`, `200`, `201 draf`, `409 Conflict` | **Lulus** |

---

## 4. Rincian Hasil E2E Testing Playwright (`npm run test:e2e`)

- **Target Browser / Viewport:** `Desktop Chrome` dan `Mobile 400px`
- **Hasil:** **25 passed · 1 skipped · 0 failed** (durasi `51.6 s`)

| File Spec | Skenario Utama | Desktop Chrome | Mobile `400px` |
| :--- | :--- | :---: | :---: |
| `tests/e2e/m4-us1.spec.ts` | `TC-M4-01` (simpan produk/jasa valid) & `TC-M4-02` (tolak input tidak lengkap) | **2/2 Lulus** | **2/2 Lulus** |
| `tests/e2e/m4-us2.spec.ts` | `TC-M4US2-01` (subtotal otomatis), `TC-M4US2-02` (kunci `Buat invoice` saat `Draf`), `TC-M4US2-03` (status `Disetujui`) | **3/3 Lulus** | **3/3 Lulus** |
| `tests/e2e/m4-us3.spec.ts` | `TC-M4US1-07` (menu adaptif Partner Produk vs Jasa) & `TC-M4US3-01..03` (Simulator M5 → detail permintaan) | **3/3 Lulus** | **3/3 Lulus** |
| `tests/e2e/smoke.spec.ts` | Smoke test halaman `/produk`, `/penawaran`, `/pelanggan`, `/invoice` & responsivitas `UI-09` | **4/4 Lulus** *(1 skipped: `UI-09` khusus mobile)* | **5/5 Lulus** *(0 horizontal overflow)* |

---

## 5. Cara Menjalankan Ulang Pengujian

1. Pastikan database Docker lokal port `5433` aktif dan migrasi sudah terpasang:
   ```powershell
   npm run db:verify
   npx prisma generate
   ```
2. **Terminal 1** — Jalankan server aplikasi lokal:
   ```powershell
   npm run dev
   ```
3. **Terminal 2** — Jalankan ketiga suite pengujian:
   ```powershell
   npm test
   npm run test:api
   npm run test:e2e
   ```

---

## 6. Kesimpulan

Seluruh pengujian otomatis (Unit, API Regression Postman/Newman, dan E2E Playwright pada Desktop & Mobile `400px`) berjalan stabil tanpa kegagalan (`0 fail`). Aplikasi Modul 4 telah memenuhi kriteria fungsional utama **PRD v4.2** serta guardrail keamanan (`NFR-01` s/d `NFR-04`).
