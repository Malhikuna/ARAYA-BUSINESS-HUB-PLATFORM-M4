# Laporan Verifikasi QA — PRO-313 (M4-US1 AC3 & M4-US3) dan Verifikasi Fix PRO-233

- **Penguji (QA):** Ahmad Dzaki
- **Tanggal Uji:** 1 Desember 2026
- **Branch Uji:** `test/pro-313-verify-us1-ac3-us3` (basis `origin/develop` @ `33be33a`)
- **Lingkungan Database:** PostgreSQL Docker Lokal (`localhost:5433/araya_business_hub`) — *bukan* Supabase Production.

## 1. Ringkasan Eksekusi Pengujian

| Suite Pengujian | Cakupan | Hasil |
| :--- | :--- | :--- |
| **Unit & Integration Test (`npm test`)** | `m3-partner-adapter.test.ts`, `partner-jasa-guard.test.ts`, `service-request-api.test.ts`, `pro-309`, `pro-310` | **Lulus 100%** untuk seluruh test terkait `PRO-313` (Total global: `167 pass`, `21 todo`, `2 fail` non-PRO-313 — lihat catatan temuan di bawah) |
| **Playwright E2E (`tests/e2e/m4-us3.spec.ts`)** | `TC-M4US1-07` (Partner Produk & Partner Jasa), `TC-M4US3-01..03` (Simulator M5 403/201 -> detail) pada `Desktop Chrome` & `Mobile 400px` | **6/6 PASS (100%)** dalam 19.2s |
| **Playwright E2E (`tests/e2e/m4-us1.spec.ts` & `UI-09`)** | Verifikasi ulang bug `PRO-233` (sidebar backdrop `Mobile 400px`) | **PASS** — `TC-M4-01`, `TC-M4-02`, dan `UI-09` di `Mobile 400px` lulus tanpa timeout backdrop |
| **Postman / Newman API Regression** | 17 request / 36 assertions (`qa/postman/araya-m4-api-regression.postman_collection.json`) termasuk 5 skenario baru `M4-US3` | **17/17 PASS (36/36 assertions, 0 fail)** dalam 5.1s |

## 2. Matriks Verifikasi Acceptance Criteria (`PRO-313`)

| ID Test Case | AC | Skenario | Status | Bukti |
| :--- | :--- | :--- | :--- | :--- |
| `TC-M4US1-05` / `TC-M4US1-07` | `M4-US1-AC3` | Fallback lokal `partner_profiles` M3, guard API `403` Partner Produk, dan menu sidebar adaptif (sembunyikan `Permintaan`/`Penawaran` + blokir rute `/permintaan` untuk Partner Produk) | **Lulus** | `m3-partner-adapter.test.ts`, `partner-jasa-guard.test.ts`, `m4-us3.spec.ts` (Desktop & Mobile 400px) |
| `TC-M4US3-01` | `M4-US3-AC1` | Pengiriman form permintaan jasa (Simulator M5 -> `POST /api/m4/v1/service-requests`) menyimpan status awal `baru` dan tampil pada halaman `/permintaan` Partner Jasa | **Lulus** | `service-request-api.test.ts`, `m4-us3.spec.ts`, Newman (`201 Created`) |
| `TC-M4US3-02` | `M4-US3-AC2` | Detail permintaan berstatus `Baru` menampilkan tautan `Buat penawaran` (`/penawaran/tambah?request_id=...`) dan pembuatan penawaran dari `service_request_id` tersimpan sebagai `draf` | **Lulus** | `m4-us3.spec.ts`, Newman (`201 Created`, `status: draf`) |
| `TC-M4US3-03` | `M4-US3-AC3` | `GET /api/m4/v1/service-requests` terisolasi per `partner_id` dan `POST` ke Partner Produk ditolak `403` (BR-13) | **Lulus** | `service-request-api.test.ts`, `m4-us3.spec.ts` (`HTTP 403`), Newman (`403` & `200` isolasi) |
| `TC-M4US3-04` | `M4-US3-AC2` | Blokir pembuatan penawaran ganda pada `service_request_id` yang sama (`HTTP 409 Conflict`) | **Lulus** | Newman (`409 Conflict`) |

## 3. Verifikasi Bug Fix `PRO-233`

- **Status:** **Terverifikasi Selesai (Siap ditutup / Done)**.
- **Hasil:** Pada viewport `Mobile 400px`, sidebar kini tertutup secara default dan hanya terbuka saat tombol `Buka menu sidebar` diklik. Seluruh form di `m4-us1.spec.ts` (`TC-M4-01`, `TC-M4-02`) dan `m4-us3.spec.ts` lulus tanpa terhalang backdrop.

## 4. Temuan Tambahan (Untuk Tindak Lanjut Tim)

1. **[FE — Minor Hydration Race] `src/app/permintaan/page.tsx:59-63`:** Saat pengguna ber-role `PARTNER_SERVICE` membuka `/permintaan` secara langsung (*direct URL load / hard refresh*), `useEffect` mengecek `isUnauthorizedRole` tanpa guard `isMounted` (berbeda dengan `RouteAccessGuard.tsx`), sehingga sempat memicu `router.replace("/produk")` pada frame hidrasi awal. Navigasi via menu sidebar berjalan normal.
2. **[BE — Unit Test Regresi Non-PRO-313]:** Pada eksekusi `npm test` global ditemukan 2 kegagalan di luar cakupan `PRO-313`:
   - `tests/unit/quotation-api.test.ts:170` (`PATCH /api/m4/v1/quotations/[id]/status` ke `ditolak` mengembalikan `500`, ekspektasi `200`).
   - `tests/unit/quotation-workflow.test.ts:59` (`POST /api/v1/quotations/Q-1/convert` dengan token Customer mengembalikan `401`, ekspektasi `403`).
3. **[QA — Penyesuaian E2E Lama]:** `tests/e2e/smoke.spec.ts` dan `tests/e2e/m4-us2.spec.ts` perlu diselaraskan dengan role `PARTNER_SERVICE` pada tiket `PRO-314` karena `RouteAccessGuard` (`PRO-309`) kini menolak role default `ADMIN` mengakses `/penawaran` dan `/invoice`.
