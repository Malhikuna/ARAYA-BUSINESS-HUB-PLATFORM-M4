# Product Requirements Document (PRD) — Modul 4: Penawaran & Tagihan Penjualan (Quotation & Sales Invoice Management)

**ARAYA BUSINESS HUB PLATFORM — DOKUMEN SPESIFIKASI KEBUTUHAN PRODUK**

| Atribut | Detail |
| :--- | :--- |
| **Kode Dokumen** | `DOC-ABH-M4-PRD-001` (Baseline Spesifikasi Teknis & Fungsional Modul 4) |
| **Nama Proyek** | Araya Business Hub Platform — Sistem ERP Badan Pengembangan Usaha (BPU) Universitas Pasundan |
| **Mata Kuliah & Kelompok** | Proyek Perangkat Lunak (Capstone) `IF21W0705` — Kelas A, Kelompok A4 (Modul 4) |
| **Versi & Tanggal Rilis** | Versi 4.2 — 2 Desember 2026 |
| **Product Owner** | Dr. Ayi Purbasari, ST., MT. (Dosen Pengampu Proyek Perangkat Lunak) |
| **Tim Pengembang Modul 4** | - **Desi Hafita Ashri** — *System Analyst & System Designer* (Analisis Kebutuhan Fungsional, Pemodelan Use Case & Skenario Dokumen PPL, serta Desain Sistem)<br>- **Hikmal Maulana** — *Backend & Integration Lead* (API Route Handlers, Kalkulasi Finansial, Auth JWT/RBAC, Midtrans & CI/CD)<br>- **Muh Ikhsan** — *Frontend Developer* (App Layout, Tailwind CSS Tokens, Komponen UI Modular & Interaktivitas Form)<br>- **Murod Adipate** — *Database Administrator* (Supabase PostgreSQL 17, Prisma ORM Schema, Seeder & Docker Local DB)<br>- **Ahmad Dzaki** — *Quality Assurance / SDET Lead* (Unit Testing, Playwright E2E, Postman/Newman & Mocking) |
| **Arsitektur & Tech Stack** | Next.js 16.4 (App Router), React 19, TypeScript 5 (Strict), Prisma ORM 7, Supabase PostgreSQL 17, Midtrans Snap |

---

## Riwayat Perubahan Dokumen (Revision History)

| Versi | Tanggal | Penulis / Kontributor | Ringkasan Perubahan Utama |
| :--- | :--- | :--- | :--- |
| `v1.0` | 07 Okt 2026 | Tim Kelompok A4 | Draf inisiasi kebutuhan awal Modul 4 Penjualan dan rancangan kasar alur transaksi. |
| `v2.0` | 23 Okt 2026 | Tim Kelompok A4 | Penyesuaian awal terhadap User Story resmi dosen dan keputusan migrasi ke arsitektur Next.js Full-Stack. |
| `v3.0` | 07 Nov 2026 | Desi H.A., Hikmal M. & Tim A4 | **Perombakan Menyeluruh & Sinkronisasi BRD (Baseline Aktif):** (1) Sinkronisasi 100% dengan *BRD Modul M4* (`TB-01`..`TB-06`, `BRQ-01`..`BRQ-13`, `BR-01`..`BR-12`, `NFR-01`..`NFR-03`, `U-01`..`U-04`), termasuk aturan penyembunyian kolom Stok/SKU/Berat pada UI Partner Jasa (`TB-06`, `TC-M4US1-05`) dengan auto-generasi `SRV-...` di backend, serta alur *Customer Tamu* tanpa akun (`TB-05`, `BR-12`) yang melacak pesanan & membayar dengan Nomor Invoice + 4 digit akhir WhatsApp; (2) Sinkronisasi skema Supabase PostgreSQL 17 (`prisma/schema.prisma` + migrasi kolom `unit` & `stock`); (3) Integrasi 7 Skenario Use Case (`UC-01`..`UC-07`) & Kontrak API `K-01`..`K-09`. |
| `v4.0` | 19 Nov 2026 | Tim Kelompok A4 (Sistem Analis) | **Penyelarasan dengan Dokumen PPL revisi:** alur permintaan jasa (M5 → M4), penawaran hanya jasa, 5 user story dan 9 use case, diagram use case, activity, class, sequence, ERD, kamus data, dan kontrak API baru. |
| `v4.1` | 30 Nov 2026 | Tim Kelompok A4 (Sistem Analis) | **Penyelarasan final Dokumen PPL & 10 keputusan klarifikasi tim:** (1) isolasi pelanggan via `customers.partner_id` + `UNIQUE (partner_id, phone)`; (2) penambahan `GET /invoices`, `GET /invoices/[id]`, `GET /orders/[id]` khusus Partner; (3) Admin dibatasi pada `UC-01` & `UC-02` dengan dropdown Partner pemilik (dikunci pada mode ubah Katalog & Pelanggan) serta pilihan Partner pada modal Impor CSV; (4) PPN disembunyikan di seluruh UI (pajak selalu `0` di DB); (5) revisi penawaran via `PUT /quotations/[id]` selama belum Disetujui (`Terkirim` → kembali ke `Draf`, `Disetujui` terkunci `422 QUOTATION_LOCKED`); (6) migrasi 3 langkah `tracking_code NOT NULL` & penyeragaman `orders.status` DB (`NEW`/`PROCESSING`/`COMPLETED`); (7) impor CSV parsial; (8) stok produk dikelola manual oleh Partner dengan validasi `422 STOCK_INSUFFICIENT` saat checkout M5. |
| `v4.2` | 02 Des 2026 | Desi H.A. & Tim Kelompok A4 | **Penyelarasan klarifikasi lanjutan System Analyst & sinkronisasi `develop`:** (1) label peran UI Admin ditetapkan `"Administrator Penjualan"` (disingkat `"Admin Penjualan"` pada badge navbar) & label menu sidebar Admin ditetapkan **`Katalog`** dan **`Pelanggan`**; (2) blokir akses URL langsung `/permintaan`, `/penawaran`, `/invoice`, `/invoice/lihat/[id]`, `/order`, dan `/order/lihat/[id]` untuk Admin di FE via `RouteAccessGuard` di `layout.tsx` (redirect ke Katalog dengan pesan `"Anda tidak memiliki akses ke halaman ini"`) dan BE (`403`); (3) arsitektur satu pintu stub `partnerService.listVerified()` sebelum API M3 siap; (4) penegasan penghapusan role Customer di RBAC, penghapusan status `Ditolak` & fitur hapus Draf pada Penawaran, serta harga satuan penawaran yang dapat diedit tanpa mengubah katalog; (5) jatuh tempo invoice default **7 hari kalender** dengan penanda visual merah `"Lewat jatuh tempo"` (status tetap `Belum lunas`, tetap dapat dibayar); (6) templat pesan WhatsApp invoice berbasis konfigurasi `M5_TRACK_URL` (`https://<domain-M5>/lacak?kode=XXXXXXXX`) dengan fallback petunjuk teks; (7) kode SKU dibuat otomatis oleh sistem untuk Produk (`PRD-...`) maupun Jasa (`SRV-...`) tanpa input SKU manual di formulir (tampil *read-only* di tabel/detail/PDF Produk dan tersembunyi di UI Partner Jasa sesuai `TB-06`); (8) fitur Impor CSV katalog ditiadakan sesuai desain Figma; (9) sinkronisasi Bab 5 & Bab 6 terhadap `develop` & PR #96 (`14 tabel` termasuk `partner_profiles` + catatan target `nama_usaha`, `payments`, dan `webhook_events`; migrasi 3 langkah `customers.partner_id`; pembedaan eksplisit skema aktual `develop` vs target v4.2 untuk `service_requests` & `quotations`; endpoint kanonik `POST /api/m4/v1/quotations/[id]/send-whatsapp`; serta detail keamanan `/track/[kode]`). |

---

## Daftar Isi

1. [Pendahuluan, Tujuan Bisnis (BRD) & Ruang Lingkup](#1-pendahuluan-tujuan-bisnis-brd--ruang-lingkup)
   - [1.1 Latar Belakang & Masalah Bisnis yang Diselesaikan](#11-latar-belakang--masalah-bisnis-yang-diselesaikan)
   - [1.2 Tujuan Bisnis (TB) & Ukuran Keberhasilan (Mengacu BRD)](#12-tujuan-bisnis-tb--ukuran-keberhasilan-mengacu-brd)
   - [1.3 Batas Ruang Lingkup (In-Scope vs Out-of-Scope)](#13-batas-ruang-lingkup-in-scope-vs-out-of-scope)
   - [1.4 Pemangku Kepentingan & Definisi Aktor Sistem](#14-pemangku-kepentingan--definisi-aktor-sistem)
2. [Spesifikasi Kebutuhan Bisnis (BRQ), User Story & Use Case](#2-spesifikasi-kebutuhan-bisnis-brq-user-story--use-case)
   - [2.1 Pemetaan Kebutuhan Bisnis (BRQ-01 s/d BRQ-14) dengan Prioritas MoSCoW](#21-pemetaan-kebutuhan-bisnis-brq-01-sd-brq-14-dengan-prioritas-moscow)
   - [2.2 Daftar User Story & Acceptance Criteria Resmi (Dokumen PPL + BRD)](#22-daftar-user-story--acceptance-criteria-resmi-dokumen-ppl--brd)
   - [2.3 Use Case Diagram & Spesifikasi Skenario 9 Use Case (UC-01 s/d UC-09)](#23-use-case-diagram--spesifikasi-skenario-9-use-case-uc-01-sd-uc-09)
   - [2.4 Activity Diagram per Use Case](#24-activity-diagram-per-use-case)
3. [Proses Bisnis Usulan (To-Be) & Arsitektur Sistem](#3-proses-bisnis-usulan-to-be--arsitektur-sistem)
   - [3.1 Alur Proses Bisnis Dua Jalur Masuk (Jalur Produk M5 & Jalur Jasa Permintaan → Penawaran)](#31-alur-proses-bisnis-dua-jalur-masuk-jalur-produk-m5--jalur-jasa-permintaan--penawaran)
   - [3.2 Arsitektur Teknis Aplikasi Full-Stack (Next.js App Router & Supabase)](#32-arsitektur-teknis-aplikasi-full-stack-nextjs-app-router--supabase)
   - [3.3 Class Diagram (Boundary–Control–Entity)](#33-class-diagram-boundarycontrolentity)
   - [3.4 Sequence Diagram per Use Case](#34-sequence-diagram-per-use-case)
4. [Aturan Bisnis (BR-01 s/d BR-14), Kalkulasi & Siklus Status](#4-aturan-bisnis-br-01-sd-br-14-kalkulasi--siklus-status)
   - [4.1 Daftar Lengkap Aturan Bisnis Resmi (BR-01 s/d BR-14) & Implementasi Sistem](#41-daftar-lengkap-aturan-bisnis-resmi-br-01-sd-br-14--implementasi-sistem)
   - [4.2 Resolusi 4 Poin Penyelarasan Kritis antara BRD dan Implementasi Teknis PRD](#42-resolusi-4-poin-penyelarasan-kritis-antara-brd-dan-implementasi-teknis-prd)
   - [4.3 Formula Kalkulasi Finansial & Pembulatan Round-Half-Up (PRO-48)](#43-formula-kalkulasi-finansial--pembulatan-round-half-up-pro-48)
   - [4.4 Matriks Status Dokumen: Pemetaan Database, API & Badge UI](#44-matriks-status-dokumen-pemetaan-database-api--badge-ui)
   - [4.5 Ketentuan Teknis Khusus: Kolom Stock/Unit & Format WhatsApp](#45-ketentuan-teknis-khusus-kolom-stockunit--format-whatsapp)
5. [Desain Skema Database Aktual (Supabase PostgreSQL 17)](#5-desain-skema-database-aktual-supabase-postgresql-17)
   - [5.1 Arsitektur Koneksi Database (Supabase Cloud & Docker Lokal)](#51-arsitektur-koneksi-database-supabase-cloud--docker-lokal)
   - [5.2 Diagram Relasi Entitas (Entity Relationship Diagram)](#52-diagram-relasi-entitas-entity-relationship-diagram)
   - [5.3 Kamus Data (Data Dictionary) Seluruh Tabel Database](#53-kamus-data-data-dictionary-seluruh-tabel-database)
6. [Spesifikasi Kontrak API & Integrasi Antarmodul](#6-spesifikasi-kontrak-api--integrasi-antarmodul)
   - [6.1 Konvensi Alamat Endpoint, Autentikasi Hibrida & Amplop Seragam](#61-konvensi-alamat-endpoint-autentikasi-hibrida--amplop-seragam)
   - [6.2 Katalog Lengkap Endpoint REST API Modul 4](#62-katalog-lengkap-endpoint-rest-api-modul-4)
   - [6.3 Contoh Payload Kontrak Permintaan Jasa (K-06), Persetujuan Penawaran, Invoice & Lacak Pesanan](#63-contoh-payload-kontrak-permintaan-jasa-k-06-persetujuan-penawaran-invoice--lacak-pesanan)
7. [Standar UI/UX, Kebutuhan Non-Fungsional, Risiko & Keputusan](#7-standar-uiux-kebutuhan-non-fungsional-risiko--keputusan)
   - [7.1 Ketentuan Antarmuka Pengguna (Panduan UI Bersama v1.0 & BRD TB-06)](#71-ketentuan-antarmuka-pengguna-panduan-ui-bersama-v10--brd-tb-06)
   - [7.2 Kebutuhan Non-Fungsional (NFR-01 s/d NFR-05) & Standar Kualitas](#72-kebutuhan-non-fungsional-nfr-01-sd-nfr-05--standar-kualitas)
   - [7.3 Matriks Risiko, Mitigasi & Keputusan Rancangan (U-01 s/d U-05)](#73-matriks-risiko-mitigasi--keputusan-rancangan-u-01-sd-u-05)

---

# 1. Pendahuluan, Tujuan Bisnis (BRD) & Ruang Lingkup

## 1.1 Latar Belakang & Masalah Bisnis yang Diselesaikan

Modul 4: Penawaran & Tagihan Penjualan (*Quotation & Sales Invoice Management*) merupakan subsistem transaksi komersial pada platform ERP Araya Business Hub untuk Badan Pengembangan Usaha (BPU) Universitas Pasundan. Modul ini memastikan setiap transaksi Partner tercatat rapi dari permintaan atau checkout hingga pesanan selesai, dengan tagihan (*invoice*) yang lunas otomatis melalui *payment gateway* Midtrans Sandbox. Partner menjual satu tipe usaha (Produk atau Jasa). Customer tidak memakai akun: produk dibeli lewat checkout M5, sedangkan jasa diminta lewat form permintaan M5, lalu partner jasa mengirim penawaran dalam bentuk PDF lewat WhatsApp dan mencatat persetujuan customer. Setiap invoice memuat kode lacak 8 digit yang dipakai customer untuk membayar dan memantau pesanan di halaman Lacak pesanan M5. Order baru terbentuk setelah invoice lunas.

| Masalah Bisnis Saat Ini (As-Is) | Dampak Bisnis | Solusi Sistem pada Modul 4 (To-Be) |
| :--- | :--- | :--- |
| Penawaran dan tagihan dibuat manual di luar platform | Transaksi tidak tercatat rapi dan sulit ditelusuri | Pencatatan permintaan (`service_requests`), penawaran (`quotations`), tagihan (`invoices`), dan pesanan (`orders`) terpusat per Partner (`TB-01`). |
| Permintaan jasa masuk lewat chat pribadi dan mudah terlewat | Calon customer jasa tidak ditindaklanjuti | Form permintaan di M5 diteruskan ke halaman Permintaan partner jasa tujuan, lalu ditindaklanjuti dengan penawaran (`TB-05` / `BR-14`). |
| Invoice dapat terbit sebelum customer menyetujui harga | Sengketa harga dan tagihan tidak diakui customer | Penawaran dikirim sebagai PDF lewat WhatsApp, dan partner mencatat persetujuan customer; invoice hanya dapat dibuat dari penawaran berstatus Disetujui (`TB-02` / `BR-06`, `BR-07`). |
| Partner memproses pesanan yang belum dibayar | Kerugian karena pesanan dikerjakan tanpa pembayaran | Order baru terbentuk otomatis saat invoice Lunas, sehingga partner hanya memproses pesanan yang sudah dibayar (`TB-07` / `BR-08`, `BR-09`). |
| Pembayaran dicek manual dari foto bukti transfer | Konfirmasi lambat dan rawan bukti transfer palsu | Pelunasan otomatis via webhook Midtrans Sandbox dengan verifikasi signature SHA-512 (`TB-03` / `BR-08`). |
| Customer harus menghubungi partner untuk menanyakan progres pesanan | Beban layanan partner naik dan kepuasan pelanggan turun | Halaman Lacak pesanan di M5 menampilkan status invoice, status order (Baru/Diproses/Selesai), dan waktu perubahan terakhir dengan kode lacak dari invoice, tanpa login (`TB-04` / `BR-10`). |
| Katalog mencampur atribut produk fisik dan layanan jasa | Partner jasa bingung mengisi kolom tidak relevan (stok, SKU, berat) | Katalog dan menu adaptif sesuai tipe usaha Partner; menu Permintaan dan Penawaran hanya untuk partner jasa (`TB-06` / `BR-13`). |

## 1.2 Tujuan Bisnis (TB) & Ukuran Keberhasilan (Mengacu BRD)

| ID Tujuan | Pernyataan Tujuan Bisnis (BRD) | Ukuran Keberhasilan & Kode Uji (Test Case) |
| :--- | :--- | :--- |
| `TB-01` | Semua transaksi partner tercatat di satu tempat | 100% invoice berasal dari penawaran yang disetujui atau dari checkout M5; tidak ada invoice tanpa sumber |
| `TB-02` | Tagihan hanya terbit untuk penawaran yang sudah disetujui customer | 0 invoice dari penawaran berstatus Draf atau Terkirim |
| `TB-03` | Pembayaran terkonfirmasi tanpa verifikasi manual | Status Lunas berubah dari notifikasi gateway tanpa aksi partner |
| `TB-04` | Customer tahu status pembayaran dan progres pesanan tanpa bertanya ke partner | Customer melihat status invoice, status order, dan waktu perubahan terakhir di halaman Lacak pesanan dengan kode lacak |
| `TB-05` | Permintaan jasa customer tidak tercecer dan cepat ditindaklanjuti | Setiap permintaan dari M5 tercatat di halaman Permintaan partner tujuan dan berubah menjadi Sudah ditawarkan setelah penawaran dibuat |
| `TB-06` | Katalog partner hanya memuat yang relevan dengan usahanya | Partner jasa tidak melihat kolom stok, SKU, atau berat; partner produk tidak melihat menu Permintaan dan Penawaran |
| `TB-07` | Partner hanya memproses pesanan yang sudah dibayar | 0 order dari invoice Belum lunas; order Baru terbentuk otomatis saat invoice Lunas |

## 1.3 Batas Ruang Lingkup (In-Scope vs Out-of-Scope)

| Termasuk Dalam Lingkup Modul 4 (In-Scope) | Di Luar Lingkup Modul 4 (Out-of-Scope) |
| :--- | :--- |
| **Katalog Produk atau Jasa Partner sesuai Tipe Usaha (`BRQ-01`):** pengelolaan item produk (SKU otomatis dari sistem, stok, satuan) atau jasa (tanpa stok, SKU, berat di UI) serta ekspor laporan PDF. | **Pendaftaran Partner & Pemilihan Tipe Usaha:** dikelola Modul 3 (M3) (`BR-01`, `BR-05`). Customer tidak mendaftar; impor CSV katalog tidak termasuk lingkup UI (sesuai desain Figma). |
| **Data Pelanggan Milik Partner (`BRQ-02`):** pencatatan data pelanggan oleh Partner/Admin dan pencatatan otomatis customer dari nomor WhatsApp saat checkout atau permintaan (`U-03`). | **Manajemen Akun, Login & Hak Akses:** otentikasi dan token izin `m4.*` untuk Partner dan Administrator dikelola Modul 1 (M1) (`K-01`). Customer tidak memakai akun. |
| **Permintaan Jasa & Penawaran (`BRQ-04` s/d `BRQ-06`):** penerimaan form permintaan dari M5, penawaran jasa dari permintaan, unduh PDF, pengiriman ke WhatsApp (`wa.me`), dan pencatatan persetujuan oleh partner. | **Katalog Publik, Keranjang, Form Checkout, Form Permintaan & Tampilan Lacak pesanan:** antarmuka customer dikelola Modul 5 (M5); M4 menyediakan API Checkout (`K-04`), Permintaan (`K-06`), dan Lacak (`K-07`). |
| **Invoice, Kode Lacak & Pembayaran Midtrans Sandbox (`BRQ-07` s/d `BRQ-09`):** konversi penawaran Disetujui atau checkout M5 menjadi invoice berkode lacak 8 digit, Snap Token, dan webhook otomatis yang sekaligus membuat order. | **Transaksi Uang Sungguhan, Refund, Cicilan & WhatsApp Business API:** hanya simulasi Midtrans Sandbox; penawaran dan invoice dikirim lewat tautan `wa.me` dan PDF dilampirkan manual. |
| **Status Order & Lacak pesanan (`BRQ-10` s/d `BRQ-12`):** pembaruan Baru → Diproses → Selesai oleh Partner dan data pelacakan (status invoice dan order) berdasarkan kode lacak. | **Kerangka Dashboard Eksekutif:** milik Modul 2 (M2); M4 hanya menyuplai `GET /api/m4/v1/dashboard-summary` (`BRQ-14`). |

## 1.4 Pemangku Kepentingan & Definisi Aktor Sistem

| Pemangku Kepentingan / Aktor | Peran terhadap Modul 4 | Mekanisme Akses & Kepentingan Utama |
| :--- | :--- | :--- |
| **Partner (Mitra Usaha)**<br>*(Aktor Langsung)* | Menjual satu tipe usaha (Produk atau Jasa), mengelola katalog & pelanggan miliknya, membuat penawaran, menerbitkan invoice, dan memperbarui status order. | Login menggunakan JWT Modul 1 (`role: "partner"`, `partner_id`, izin `m4.*`). Hanya dapat melihat menu, form, dan data milik `partner_id`-nya sendiri (`BR-03`). |
| **Customer (Pembeli tanpa Akun)**<br>*(Aktor Langsung)* | Meminta jasa lewat form M5 atau membeli produk lewat checkout M5, menyampaikan persetujuan penawaran lewat WhatsApp, membayar invoice via Midtrans Sandbox, dan memantau pesanan. | Tidak mendaftar dan tidak login. Diidentifikasi dari nama dan nomor WhatsApp; hanya dapat membuka data pesanannya dengan kode lacak 8 digit pada invoice (`BR-10`). |
| **Administrator Penjualan**<br>*(Aktor Langsung)* | Mengelola data katalog produk/jasa dan data pelanggan milik seluruh Partner (`UC-01`, `UC-02`). Tidak terlibat dalam permintaan, penawaran, invoice, dan order. | Login menggunakan JWT Modul 1 (`role: "admin"`, izin `m4.*`). Pada UI Modul 4 selalu ditampilkan dengan label **"Administrator Penjualan"** (boleh disingkat **"Admin Penjualan"** pada badge navbar), bukan "Super Admin". Akses lintas partner hanya untuk menu **Katalog** dan **Pelanggan** (`BR-03`). |
| **Kelompok A1 (M1), A2 (M2), A3 (M3), A5 (M5)**<br>*(Sistem Lintas Modul)* | - **M1:** Penyedia JWT & izin `m4.*` (Partner, Admin)<br>- **M2:** Penerima ringkasan penjualan (`BRQ-14`)<br>- **M3:** Penyedia `partner_id` dan `tipe_usaha`<br>- **M5:** Pemanggil API Checkout (`K-04`), Permintaan Jasa (`K-06`), dan Lacak pesanan (`K-07`) | Integrasi melalui REST API `/api/m4/v1/...` menggunakan Bearer JWT (untuk request berbasis sesi) atau header `X-Service-Key` (untuk komunikasi antarmodul / checkout tamu M5). |

---

# 2. Spesifikasi Kebutuhan Bisnis (BRQ), User Story & Use Case

## 2.1 Pemetaan Kebutuhan Bisnis (BRQ-01 s/d BRQ-14) dengan Prioritas MoSCoW

Seluruh kebutuhan bisnis pada dokumen BRD diturunkan secara langsung ke dalam User Story, Use Case, dan kontrak API teknis Modul 4 dengan skala prioritas MoSCoW (*Must* = wajib ada pada rilis proyek; *Should* = penting dan diimplementasikan untuk keamanan/integrasi):

| ID BRQ | Pernyataan Kebutuhan Bisnis (BRD) | Prioritas | Ketelusuran User Story, Use Case & Aturan Bisnis |
| :--- | :--- | :--- | :--- |
| `BRQ-01` | Partner mencatat produk atau jasa sesuai tipe usaha yang dipilih saat mendaftar. | **Must** | `M4-US1` / `UC-01` — `BR-01`, `BR-02`, `TB-06` |
| `BRQ-02` | Partner dan Administrator mencatat data pelanggan sebagai dasar penawaran dan transaksi. | **Must** | `M4-US1` / `UC-02` — `BR-03`, `U-03` |
| `BRQ-03` | Data yang tidak lengkap tidak boleh tersimpan. | **Must** | `M4-US1 AC-2` / `UC-01`, `UC-02` — `BR-04` |
| `BRQ-04` | Permintaan jasa dari customer di M5 diterima partner jasa tujuan dan ditindaklanjuti. | **Must** | `M4-US3` / `UC-03` — `BR-13`, `BR-14`, `TB-05` |
| `BRQ-05` | Partner jasa membuat penawaran dari permintaan (hanya berisi jasa), mengunduhnya sebagai PDF, dan mengirimkannya ke WhatsApp customer. | **Must** | `M4-US2 AC-4, AC-5` / `UC-04` — `BR-06`, `BR-13` |
| `BRQ-06` | Partner mencatat persetujuan penawaran yang disampaikan customer lewat WhatsApp. | **Must** | `M4-US2 AC-3` / `UC-05` — `BR-06`, `U-05` |
| `BRQ-07` | Invoice hanya terbit dari penawaran yang disetujui atau dari checkout M5, dan memuat kode lacak 8 digit acak. | **Must** | `M4-US2 AC-1, AC-2` / `UC-06` — `BR-07`, `BR-12`, `TB-02` |
| `BRQ-08` | Customer membayar invoice lewat payment gateway tanpa login; status lunas berubah otomatis dan order Baru terbentuk. | **Must** | `M4-US4 AC-1` / `UC-07` — `BR-08`, `TB-03`, `TB-07` |
| `BRQ-09` | Pembayaran yang gagal tidak mengubah status tagihan dan tidak membuat order. | **Must** | `M4-US4 AC-2` / `UC-07` — `BR-08` |
| `BRQ-10` | Partner memperbarui progres pesanan, dan waktu setiap perubahan tercatat. | **Must** | `M4-US5 AC-1` / `UC-08` — `BR-09` |
| `BRQ-11` | Pesanan yang selesai tidak dapat diubah lagi. | **Must** | `M4-US5 AC-2` / `UC-08` — `BR-09` |
| `BRQ-12` | Customer melacak status invoice dan status order dengan kode lacak dari invoice, tanpa login. | **Must** | `M4-US5 AC-3` / `UC-09` — `BR-10`, `TB-04`, `NFR-02` |
| `BRQ-13` | Checkout produk di M5 menghasilkan invoice dan kode lacak di M4. | **Must** | `Kontrak M5-US4` — `BR-07`, `BR-11`, `U-01` |
| `BRQ-14` | Ringkasan penjualan tersedia untuk dashboard bersama. | **Should** | `Kontrak M2-US2` — `K-03` |

## 2.2 Daftar User Story & Acceptance Criteria Resmi (Dokumen PPL + BRD)

| ID Story | User Story Resmi (Dokumen PPL) | Acceptance Criteria Resmi (Dokumen PPL) & Penyelarasan Aturan Bisnis BRD |
| :--- | :--- | :--- |
| **`M4-US1`**<br>Katalog Produk/Jasa & Data Pelanggan | Sebagai Administrator/Partner, saya ingin menginput data produk/jasa dan pelanggan, supaya transaksi tercatat rapi. | - **AC 1 (Resmi):** *Given* data produk/pelanggan valid, *When* disimpan, *Then* tersedia untuk transaksi.<br>- **AC 2 (Tambahan kelompok):** *Given* data tidak lengkap, *When* disimpan, *Then* sistem tolak & minta lengkapi.<br>- **AC 3 (Tambahan kelompok):** *Given* partner bertipe produk atau jasa, *When* membuka menu M4, *Then* hanya data dan menu sesuai tipe usahanya yang tampil (menu Permintaan dan Penawaran hanya untuk partner jasa). |
| **`M4-US2`**<br>Penawaran Jasa & Pembuatan Invoice | Sebagai Partner, saya ingin membuat penawaran (*quotation*) dan invoice, supaya transaksi tercatat jelas dan dapat ditagih. | - **AC 1 (Resmi):** *Given* quotation disetujui, *When* dibuat invoice, *Then* invoice berstatus "belum lunas".<br>- **AC 2 (Tambahan kelompok):** *Given* quotation belum disetujui, *When* coba buat invoice, *Then* sistem tidak mengizinkan.<br>- **AC 3 (Tambahan kelompok):** *Given* quotation berstatus "terkirim" dan Customer menyatakan setuju lewat WhatsApp, *When* Partner menandai penawaran "disetujui" di halaman penawaran, *Then* status menjadi "disetujui" sehingga invoice dapat dibuat.<br>- **AC 4 (Tambahan kelompok):** *Given* permintaan jasa dari Customer, *When* Partner menekan "Buat penawaran", *Then* form penawaran terisi otomatis dari data permintaan dan hanya dapat berisi jasa.<br>- **AC 5 (Tambahan kelompok):** *Given* quotation tersimpan, *When* Partner menekan "Unduh PDF" lalu "Kirim ke WhatsApp", *Then* file PDF penawaran terunduh, WhatsApp terbuka ke nomor yang diisi Customer di M5, dan status menjadi "terkirim". |
| **`M4-US3`**<br>Permintaan Jasa *(story baru)* | Sebagai Partner jasa, saya ingin melihat permintaan jasa dari Customer dan membuat penawaran darinya, supaya permintaan segera ditindaklanjuti. | - **AC 1 (Tambahan kelompok):** *Given* Customer mengirim form permintaan di M5, *When* diteruskan, *Then* permintaan muncul di halaman Permintaan milik Partner tujuan dengan status "baru".<br>- **AC 2 (Tambahan kelompok):** *Given* permintaan berstatus "baru", *When* Partner membuka detail lalu menekan "Buat penawaran" dan menyimpannya, *Then* permintaan berstatus "sudah ditawarkan" dan penawaran muncul di halaman Penawaran.<br>- **AC 3 (Tambahan kelompok):** *Given* Partner membuka halaman Permintaan, *When* daftar dimuat, *Then* hanya permintaan untuk Partner itu yang tampil. |
| **`M4-US4`**<br>Pembayaran Invoice | Sebagai Customer, saya ingin membayar Invoice melalui payment gateway (simulasi sandbox), supaya status Invoice otomatis lunas tanpa verifikasi manual. | - **AC 1 (Resmi):** *Given* invoice belum lunas, *When* bayar via gateway berhasil, *Then* status otomatis "lunas" dan order berstatus "baru" terbentuk.<br>- **AC 2 (Tambahan kelompok):** *Given* pembayaran gagal, *When* gateway respon gagal, *Then* status invoice tetap "belum lunas" dan order belum terbentuk. |
| **`M4-US5`**<br>Status Order | Sebagai Partner, saya ingin memperbarui status Order (diproses, selesai), supaya Customer mengetahui progres pesanannya. | - **AC 1 (Resmi):** *Given* Order berstatus baru, *When* partner ubah ke "diproses", *Then* status tersimpan & waktu perubahan tercatat.<br>- **AC 2 (Tambahan kelompok):** *Given* Order berstatus "selesai", *When* partner coba ubah status lagi, *Then* sistem tolak.<br>- **AC 3 (Tambahan kelompok):** *Given* Customer menerima invoice dari M4 yang memuat kode lacak, *When* Customer memasukkan kode tersebut di halaman Lacak pesanan M5, *Then* status invoice serta status order terkini (baru/diproses/selesai) beserta waktu perubahan terakhir tampil; bila invoice belum lunas tampil "Menunggu pembayaran", dan bila kode tidak ditemukan sistem menampilkan "Kode lacak tidak ditemukan". |

## 2.3 Use Case Diagram & Spesifikasi Skenario 9 Use Case (UC-01 s/d UC-09)

Use case diagram menggambarkan sembilan use case Modul 4 beserta aktornya. Skenario setiap use case mengikuti Dokumen PPL revisi terbaru: penawaran dikirim sebagai PDF dan persetujuannya dicatat partner (`UC-04`, `UC-05`), invoice memuat kode lacak (`UC-06`), dan customer tanpa akun membayar serta melacak pesanan dengan kode lacak (`UC-07`, `UC-09`).

Hubungan setiap use case dengan user story dan acceptance criteria-nya:

| ID Use Case | Use Case & Aktor | User Story | Alur Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `UC-01` | **Mengelola data produk/jasa**<br>*Aktor:* Administrator, Partner | `M4-US1` | **AC 1:** data valid tersimpan (*main flow*).<br>**AC 2:** data tidak lengkap ditolak (*exception flow*).<br>**AC 3 (tambahan):** partner hanya melihat dan mengelola item sesuai tipe usahanya, produk atau jasa (prasyarat *main flow*). |
| `UC-02` | **Mengelola data pelanggan**<br>*Aktor:* Administrator, Partner | `M4-US1` | **AC 1** dan **AC 2** sama seperti `UC-01`. |
| `UC-03` | **Mengelola permintaan jasa**<br>*Aktor:* Partner | `M4-US3` | **AC 1:** permintaan dari M5 masuk ke halaman Permintaan dengan status "baru" (*main flow*).<br>**AC 2:** Partner membuka detail, menekan "Buat penawaran", dan permintaan berstatus "sudah ditawarkan" (lanjut ke `UC-04`).<br>**AC 3:** Partner hanya melihat permintaan miliknya. Menu ini hanya tampil untuk partner jasa (`M4-US1 AC 3`). |
| `UC-04` | **Membuat penawaran (quotation)**<br>*Aktor:* Partner | `M4-US2` | **AC 4 (tambahan):** penawaran dibuat dari permintaan, form terisi otomatis, hanya berisi jasa, dan tersimpan berstatus "draf" (*main flow*).<br>**AC 5 (tambahan):** Partner menekan "Unduh PDF" lalu "Kirim ke WhatsApp", PDF penawaran dikirim ke Customer, dan status menjadi "terkirim". Dipicu dari `UC-03` (relasi `«extend»`, `M4-US3 AC 2`). |
| `UC-05` | **Menyetujui penawaran**<br>*Aktor:* Partner | `M4-US2` | **AC 3 (tambahan):** setelah Customer menyatakan setuju lewat WhatsApp, Partner menandai penawaran berstatus "terkirim" menjadi "disetujui" di halaman penawaran (*main flow*).<br>**AC 2 US2** juga terkait, karena status persetujuan ini menentukan apakah invoice boleh dibuat di `UC-06`. |
| `UC-06` | **Membuat invoice**<br>*Aktor:* Partner | `M4-US2` | **AC 1:** quotation disetujui, invoice berstatus "belum lunas" (*main flow*).<br>**AC 2:** quotation belum disetujui, sistem menolak (*exception flow*).<br>Status "disetujui" sebagai prasyarat berasal dari AC 3 di `UC-05`. **Tambahan:** invoice memuat kode lacak berupa 8 digit acak yang dibuat sistem dan dikirim ke Customer lewat WhatsApp, sebagai dasar pelacakan pesanan di M5 (`UC-09`). Order belum dibuat pada tahap ini. |
| `UC-07` | **Membayar invoice**<br>*Aktor:* Customer | `M4-US4` | **AC 1:** bayar via gateway berhasil, status "lunas" dan order berstatus "baru" terbentuk (*main flow*).<br>**AC 2:** gateway gagal, status tetap "belum lunas" dan order belum terbentuk (*exception flow*). |
| `UC-08` | **Memperbarui status order**<br>*Aktor:* Partner | `M4-US5` | **AC 1:** order berstatus "baru" (terbentuk setelah invoice lunas di `UC-07`) diubah ke "diproses", tersimpan dan waktunya tercatat (*main flow*).<br>**AC 2:** order "selesai" tidak bisa diubah lagi (*exception flow*). |
| `UC-09` | **Melihat status order**<br>*Aktor:* Customer | `M4-US5` | **AC 3 (tambahan):** Customer memasukkan kode lacak dari invoice di halaman Lacak pesanan M5; bila kode ditemukan, status invoice dan status order terkini (baru/diproses/selesai) beserta waktu perubahan terakhir tampil, atau "Menunggu pembayaran" bila belum lunas (*main flow*); bila tidak ditemukan tampil "Kode lacak tidak ditemukan" (*exception flow*). Sejalan dengan tujuan US5 ("supaya Customer mengetahui progres"). |

Spesifikasi skenario utama dan alternatif setiap use case:

### UC-01: Mengelola Data Produk/Jasa
- **Terkait:** `M4-US1` | **Aktor:** Administrator, Partner
- **Tujuan:** Menyimpan data produk/jasa partner sesuai tipe usahanya agar tersedia untuk transaksi.
- **Endpoint Terkait:** `GET` & `POST /api/m4/v1/products`, `PUT` & `DELETE /products/[id]`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Aktor sudah login dan berada pada halaman utama aplikasi. Partner sudah terverifikasi di M3 dan memiliki tipe usaha (produk atau jasa).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Aktor memilih menu Katalog (Admin), Produk (Partner Produk), atau Jasa (Partner Jasa). | 1. Untuk Partner: sistem membaca tipe usaha partner dan menampilkan item miliknya (hanya produk atau hanya jasa). Untuk Administrator: sistem menampilkan katalog seluruh partner dengan kolom Partner dan filter per partner. |
| 2. Aktor memilih "Tambah produk" atau "Tambah jasa". | 2. Sistem menampilkan form input sesuai tipe usaha partner tanpa input SKU manual (kode SKU dibuat otomatis oleh sistem untuk Produk `PRD-...` maupun Jasa `SRV-...`). Pada role Administrator, dropdown "Partner pemilik" (partner terverifikasi M3) wajib dipilih di urutan pertama; tipe item otomatis mengikuti `tipe_usaha` partner dan tidak bisa diubah (field Jasa menyembunyikan SKU, stok, berat). Pada mode ubah, partner pemilik tidak bisa diganti. |
| 3. Aktor mengisi data secara lengkap dan memilih "Simpan". | 3. Sistem memvalidasi data (`partner_id` diambil dari JWT untuk Partner; wajib di payload dan tervalidasi di M3 untuk Administrator), menyimpan item berstatus "Aktif", lalu menampilkan pesan "Produk/jasa tersimpan". |

*Kondisi Akhir:* Data produk/jasa tersimpan, tampil pada daftar sesuai tipe usaha partner, dan tersedia untuk transaksi.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Aktor sudah login dan berada pada halaman utama aplikasi. Partner sudah terverifikasi di M3 dan memiliki tipe usaha (produk atau jasa).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Aktor memilih menu Produk/Jasa. | 1. Sistem menampilkan daftar item sesuai tipe usaha partner. |
| 2. Aktor memilih "Tambah produk" atau "Tambah jasa". | 2. Sistem menampilkan form input sesuai tipe usaha partner. |
| 3. Aktor mengosongkan kolom wajib dan memilih "Simpan". | 3. Sistem menolak penyimpanan dan menampilkan pesan "Data belum lengkap" beserta kolom yang harus dilengkapi. |

*Kondisi Akhir:* Data tidak tersimpan dan sistem menampilkan pesan bahwa data belum lengkap.

---

### UC-02: Mengelola Data Pelanggan
- **Terkait:** `M4-US1` | **Aktor:** Administrator, Partner
- **Tujuan:** Menyimpan data pelanggan yang dapat dipakai pada penawaran, invoice, dan order.
- **Endpoint Terkait:** `GET` & `POST /api/m4/v1/customers`, `PUT` & `DELETE /customers/[id]`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Aktor sudah login dan berada pada halaman utama aplikasi.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Aktor memilih menu Pelanggan. | 1. Untuk Partner: sistem menampilkan daftar pelanggan milik partner (`WHERE partner_id`). Untuk Administrator: sistem menampilkan pelanggan seluruh partner dengan kolom Partner dan filter per partner. |
| 2. Aktor memilih "Tambah pelanggan". | 2. Sistem menampilkan form input pelanggan. Pada role Administrator, dropdown "Partner pemilik" (partner terverifikasi M3) wajib dipilih di urutan pertama (dan tampil nonaktif / tidak bisa diganti pada mode ubah; `PUT` mengabaikan `partner_id`). |
| 3. Aktor mengisi data pelanggan secara lengkap (kolom wajib: Nama dan Nomor WhatsApp; email & alamat opsional) dan memilih "Simpan". | 3. Sistem memvalidasi kolom wajib, format email bila diisi (tidak harus unik), serta keunikan `(partner_id, phone)`, menyimpan data, dan menampilkan pesan "Pelanggan tersimpan". |

*Kondisi Akhir:* Data pelanggan tersimpan, tampil pada daftar pelanggan, dan tersedia untuk transaksi.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Aktor sudah login dan berada pada halaman utama aplikasi.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Aktor memilih menu Pelanggan. | 1. Sistem menampilkan daftar pelanggan milik partner. |
| 2. Aktor memilih "Tambah pelanggan". | 2. Sistem menampilkan form input pelanggan. |
| 3. Aktor mengosongkan kolom wajib dan memilih "Simpan". | 3. Sistem menolak penyimpanan dan menampilkan pesan "Data belum lengkap" beserta kolom yang harus dilengkapi. |

*Kondisi Akhir:* Data tidak tersimpan dan sistem menampilkan pesan bahwa data belum lengkap.

---

### UC-03: Mengelola Permintaan Jasa
- **Terkait:** `M4-US3` | **Aktor:** Partner
- **Tujuan:** Menindaklanjuti permintaan jasa dari Customer sebagai dasar pembuatan penawaran.
- **Endpoint Terkait:** `POST /api/m4/v1/service-requests` (`K-06`), `GET /service-requests`, `GET /service-requests/[id]`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login dan berada pada halaman utama aplikasi. Customer sudah mengirim form permintaan dari M5.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Permintaan. | 1. Sistem menampilkan daftar permintaan milik partner, berisi nama permintaan, nama Customer, nomor telepon, waktu masuk, dan status. |
| 2. Partner memilih aksi detail pada permintaan berstatus "Baru". | 2. Sistem menampilkan isi permintaan secara lengkap beserta tombol "Buat penawaran". |
| 3. Partner memilih "Buat penawaran". | 3. Sistem menampilkan form penawaran yang terisi otomatis dari data permintaan (dilanjutkan pada `UC-04`). |

*Kondisi Akhir:* Form penawaran terbuka dengan data permintaan. Setelah penawaran disimpan, permintaan berstatus "Sudah ditawarkan".

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login dan berada pada halaman utama aplikasi. Permintaan sudah dibuatkan penawaran.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Permintaan. | 1. Sistem menampilkan daftar permintaan milik partner. |
| 2. Partner memilih aksi detail pada permintaan berstatus "Sudah ditawarkan". | 2. Sistem menampilkan isi permintaan tanpa tombol "Buat penawaran" dan menampilkan tautan ke penawaran terkait. |
| 3. Partner memilih tautan penawaran. | 3. Sistem menampilkan detail penawaran pada halaman Penawaran. |

*Kondisi Akhir:* Tidak ada penawaran ganda untuk satu permintaan.

---

### UC-04: Membuat Penawaran
- **Terkait:** `M4-US2` | **Aktor:** Partner
- **Tujuan:** Menyusun penawaran jasa berdasarkan permintaan Customer dan mengirimkannya kepada Customer dalam bentuk PDF.
- **Endpoint Terkait:** `POST /api/m4/v1/quotations`, `PUT /api/m4/v1/quotations/[id]`, `GET /api/m4/v1/quotations/[id]/pdf`, `POST /api/m4/v1/quotations/[id]/send-whatsapp`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login, membuka permintaan berstatus "Baru" (`UC-03`), dan memiliki data jasa berstatus aktif.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih "Buat penawaran" pada detail permintaan. | 1. Sistem menampilkan form penawaran yang terisi data Customer dan nama permintaan. |
| 2. Partner memilih jasa, mengisi atau menyesuaikan harga satuan, jumlah, dan catatan, lalu memilih "Simpan". | 2. Sistem mengisi harga default dari katalog namun mengizinkan Partner mengubah harga satuan sesuai negosiasi (disimpan di `quotation_items.unit_price` tanpa mengubah harga katalog), memvalidasi item hanya jasa aktif milik partner, menghitung total (`Subtotal - Diskon`, tanpa PPN), menyimpan penawaran berstatus "Draf", menandai permintaan "Sudah ditawarkan", dan menampilkan pesan "Penawaran tersimpan". |
| 3. Partner membuka detail penawaran dan memilih "Unduh PDF". | 3. Sistem mengonversi detail penawaran menjadi file PDF dan mengunduhnya. |
| 4. Partner memilih "Kirim ke WhatsApp". | 4. Sistem membuka WhatsApp ke nomor Customer dari form M5 dengan pesan berisi nomor penawaran dan total, lalu mengubah status menjadi "Terkirim" dan mencatat waktu kirim. |

*Kondisi Akhir:* Partner melampirkan PDF penawaran pada chat WhatsApp. Penawaran berstatus "Terkirim" dan menunggu jawaban Customer.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login dan membuka permintaan berstatus "Baru" (`UC-03`).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih "Buat penawaran" pada detail permintaan. | 1. Sistem menampilkan form penawaran yang terisi data Customer dan nama permintaan. |
| 2. Partner tidak memilih jasa atau mengosongkan kolom wajib, lalu memilih "Simpan". | 2. Sistem menolak penyimpanan dan menampilkan pesan "Data belum lengkap" beserta kolom yang harus dilengkapi. |

*Kondisi Akhir:* Penawaran tidak tersimpan dan permintaan tetap berstatus "Baru".

**Skenario Tambahan — Mengubah Penawaran (Revisi Harga via WhatsApp, menunggu konfirmasi PO):** Penawaran boleh diedit selama belum berstatus "Disetujui" (`PUT /api/m4/v1/quotations/[id]`) dengan nomor `PNW-` tetap dan `updated_at` diperbarui. Edit pada status "Draf" tetap "Draf"; edit pada status "Terkirim" mengembalikan status ke "Draf" dan mengosongkan `sent_at` sehingga Partner wajib mengunduh PDF dan mengirim ulang ke WhatsApp. Status "Disetujui" terkunci (`422 QUOTATION_LOCKED`) dan tombol Ubah tidak tampil. Penawaran hanya memiliki 3 status (`Draf`, `Terkirim`, `Disetujui` — tanpa status `Ditolak`) dan tidak menyediakan fitur hapus penawaran `Draf`.

---

### UC-05: Menyetujui Penawaran
- **Terkait:** `M4-US2` | **Aktor:** Partner
- **Tujuan:** Mencatat persetujuan Customer atas penawaran sebagai syarat pembuatan invoice.
- **Endpoint Terkait:** `POST /api/m4/v1/quotations/[id]/approve`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Partner sudah login. Penawaran berstatus "Terkirim" dan Customer sudah menyatakan setuju lewat WhatsApp.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Penawaran. | 1. Sistem menampilkan daftar penawaran milik partner. |
| 2. Partner membuka penawaran berstatus "Terkirim". | 2. Sistem menampilkan detail penawaran beserta tombol "Tandai disetujui". |
| 3. Partner memilih "Tandai disetujui". | 3. Sistem menampilkan konfirmasi "Customer sudah menyetujui penawaran ini?". |
| 4. Partner memilih "Ya". | 4. Sistem memeriksa status penawaran, mengubahnya menjadi "Disetujui", mencatat waktu persetujuan, lalu menampilkan pesan "Penawaran disetujui" beserta tombol "Buat invoice". |

*Kondisi Akhir:* Penawaran berstatus "Disetujui" dan Partner dapat melanjutkan ke pembuatan invoice (`UC-06`).

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Partner sudah login. Penawaran berstatus "Terkirim" dan Customer menyatakan tidak setuju atau belum memberi jawaban.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Penawaran. | 1. Sistem menampilkan daftar penawaran milik partner. |
| 2. Partner membuka penawaran berstatus "Terkirim". | 2. Sistem menampilkan detail penawaran beserta tombol "Tandai disetujui". |
| 3. Partner menutup detail tanpa memilih "Tandai disetujui". | 3. Sistem mempertahankan status "Terkirim" dan tombol "Buat invoice" belum tersedia. |

*Kondisi Akhir:* Status penawaran tetap "Terkirim" dan invoice belum dapat dibuat.

---

### UC-06: Membuat Invoice
- **Terkait:** `M4-US2` | **Aktor:** Partner
- **Tujuan:** Membuat tagihan dari penawaran yang sudah disetujui Customer dan mengirimkannya beserta kode lacak.
- **Endpoint Terkait:** `POST /api/m4/v1/quotations/[id]/convert`, `GET /api/m4/v1/invoices`, `GET /api/m4/v1/invoices/[id]`, `POST /api/m4/v1/invoices/[id]/send`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login dan berada pada halaman utama aplikasi. Penawaran sudah disetujui Customer (`UC-05`).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Penawaran. | 1. Sistem menampilkan daftar penawaran milik partner. |
| 2. Partner membuka penawaran berstatus "Disetujui". | 2. Sistem menampilkan detail penawaran beserta tombol "Buat invoice". |
| 3. Partner memilih "Buat invoice". | 3. Sistem memeriksa status penawaran, membuat invoice bernomor unik berstatus "Belum lunas" dengan jatuh tempo default **7 hari kalender** beserta kode lacak 8 digit acak yang dibuat sistem, lalu menampilkan pesan "Invoice dibuat". |
| 4. Partner memilih "Kirim invoice ke WhatsApp". | 4. Sistem membuka WhatsApp ke nomor Customer dengan pesan berisi nomor invoice, total tagihan, kode lacak 8 digit, serta URL halaman Lacak (`M5_TRACK_URL`, usulan `https://<domain-M5>/lacak?kode=XXXXXXXX`; selama belum disepakati M5 diganti teks petunjuk *"Buka menu Lacak pesanan di Araya Business Hub dan masukkan kode lacak di atas."*). |

*Kondisi Akhir:* Invoice berstatus "Belum lunas" tercatat dan Customer menerima invoice beserta kode lacak. Order akan terbentuk setelah invoice lunas (`UC-07`).

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Partner bertipe jasa sudah login dan berada pada halaman utama aplikasi. Penawaran berstatus "Terkirim" dan belum disetujui Customer.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Penawaran. | 1. Sistem menampilkan daftar penawaran milik partner. |
| 2. Partner membuka penawaran berstatus "Terkirim". | 2. Sistem menampilkan detail penawaran dengan keterangan "Menunggu persetujuan customer". |
| 3. Partner memilih "Buat invoice". | 3. Sistem menolak pembuatan invoice dan menampilkan pesan "Invoice belum dapat dibuat. Penawaran belum disetujui customer.". |

*Kondisi Akhir:* Invoice tidak terbentuk dan status penawaran tetap "Terkirim".

---

### UC-07: Membayar Invoice
- **Terkait:** `M4-US4` | **Aktor:** Customer
- **Tujuan:** Melunasi invoice melalui payment gateway sehingga status invoice berubah otomatis dan pesanan dapat diproses Partner.
- **Endpoint Terkait:** `POST /api/m4/v1/track/[kode]/payments`, `POST /webhooks/payments/midtrans`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Customer sudah membuka hasil Lacak pesanan di M5 dengan kode lacak dari invoice (`UC-09`). Invoice berstatus "Belum lunas" dan pesanan tampil "Menunggu pembayaran".

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Customer memilih "Bayar sekarang". | 1. Sistem memeriksa invoice masih "Belum lunas" (tetap dapat dibayar meski melewati jatuh tempo karena tiap klik membuat sesi transaksi Midtrans baru), membuat transaksi pembayaran, dan menampilkan halaman pembayaran payment gateway (sandbox). |
| 2. Customer memilih metode pembayaran dan menyelesaikan pembayaran. | 2. Sistem menerima notifikasi berhasil dari payment gateway, memverifikasi signature, mengubah status invoice menjadi "Lunas", mencatat waktu pembayaran, dan membuat order berstatus "Baru". |
| 3. Customer kembali ke halaman Lacak pesanan. | 3. Sistem menampilkan pesan "Pembayaran berhasil", status invoice "Lunas", dan status order "Baru". |

*Kondisi Akhir:* Invoice berstatus "Lunas" tanpa verifikasi manual dan order berstatus "Baru" siap diproses Partner.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Customer sudah membuka hasil Lacak pesanan di M5 dengan kode lacak dari invoice (`UC-09`). Invoice berstatus "Belum lunas".

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Customer memilih "Bayar sekarang". | 1. Sistem membuat transaksi pembayaran dan menampilkan halaman pembayaran payment gateway (sandbox). |
| 2. Customer membatalkan pembayaran atau pembayaran ditolak pada halaman payment gateway. | 2. Sistem menerima notifikasi gagal dari payment gateway, mencatat percobaan pembayaran, dan mempertahankan status "Belum lunas". |
| 3. Customer kembali ke halaman Lacak pesanan. | 3. Sistem menampilkan pesan "Pembayaran gagal. Silakan coba lagi." dan tombol "Bayar sekarang" tetap tersedia. |

*Kondisi Akhir:* Status invoice tetap "Belum lunas", order belum dibuat, dan Customer dapat membayar ulang.

---

### UC-08: Memperbarui Status Order
- **Terkait:** `M4-US5` | **Aktor:** Partner
- **Tujuan:** Mencatat progres order agar Customer mengetahui perkembangan pesanannya.
- **Endpoint Terkait:** `GET /api/m4/v1/orders`, `GET /api/m4/v1/orders/[id]`, `PATCH /api/m4/v1/orders/[id]/status`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Partner sudah login dan berada pada halaman utama aplikasi. Terdapat order berstatus "Baru" milik partner, yang terbentuk setelah invoice lunas (`UC-07`).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Order. | 1. Sistem menampilkan daftar order milik partner beserta statusnya. |
| 2. Partner membuka order berstatus "Baru". | 2. Sistem menampilkan detail order, data Customer, invoice terkait, dan tombol "Proses order". |
| 3. Partner memilih "Proses order". | 3. Sistem mengubah status menjadi "Diproses", mencatat waktu perubahan dan pengubahnya, lalu menampilkan pesan "Status order diperbarui". |
| 4. Setelah pekerjaan selesai, Partner memilih "Selesaikan order". | 4. Sistem mengubah status menjadi "Selesai", mencatat waktu perubahan, dan menampilkan pesan "Status order diperbarui". |

*Kondisi Akhir:* Status order tersimpan beserta waktu setiap perubahan dan dapat dilihat Customer.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Partner sudah login dan berada pada halaman utama aplikasi. Terdapat order berstatus "Selesai" milik partner.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Partner memilih menu Order. | 1. Sistem menampilkan daftar order milik partner beserta statusnya. |
| 2. Partner membuka order berstatus "Selesai". | 2. Sistem menampilkan detail order dengan tombol perubahan status nonaktif. |
| 3. Partner mencoba mengubah status order. | 3. Sistem menolak perubahan dan menampilkan pesan "Order sudah selesai dan tidak dapat diubah". |

*Kondisi Akhir:* Status order tetap "Selesai" dan tidak ada perubahan yang tersimpan.

---

### UC-09: Melihat Status Order
- **Terkait:** `M4-US5` | **Aktor:** Customer
- **Tujuan:** Memantau status pembayaran dan progres pesanan secara mandiri tanpa perlu login.
- **Endpoint Terkait:** `GET /api/m4/v1/track/[kode]`

**Skenario Utama (Main Flow)** — *Kondisi Awal:* Customer sudah menerima invoice dari M4 yang memuat kode lacak (produk: setelah checkout di M5, jasa: setelah Partner membuat dan mengirim invoice).

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Customer membuka halaman Lacak pesanan di M5. | 1. Sistem menampilkan form kode lacak 8 digit. |
| 2. Customer memasukkan kode lacak dari invoice, lalu memilih "Lacak pesanan". | 2. Sistem mencari invoice berdasarkan kode lacak, lalu menampilkan status invoice dan status order terkini (Baru/Diproses/Selesai) beserta waktu perubahan terakhir. Jika invoice belum lunas, pesanan tampil "Menunggu pembayaran" beserta tombol "Bayar sekarang". |

*Kondisi Akhir:* Customer mengetahui status pembayaran dan progres pesanan beserta waktu perubahan terakhirnya.

**Skenario Alternatif (Exception Flow)** — *Kondisi Awal:* Customer sudah menerima invoice dari M4 yang memuat kode lacak.

| Aksi Aktor | Reaksi Sistem |
| :--- | :--- |
| 1. Customer membuka halaman Lacak pesanan di M5. | 1. Sistem menampilkan form kode lacak 8 digit. |
| 2. Customer memasukkan kode lacak yang salah, lalu memilih "Lacak pesanan". | 2. Sistem menampilkan pesan "Kode lacak tidak ditemukan. Periksa kembali kode pada invoice." tanpa menampilkan data pesanan. |

*Kondisi Akhir:* Data pesanan tidak ditampilkan dan Customer dapat memeriksa kode lalu mencoba lagi.

---

## 2.4 Activity Diagram per Use Case

Ringkasan alur aktivitas aktor dan sistem pada setiap use case (skenario utama dan alternatif):

| No | Use Case | Ringkasan Alur Utama |
| :--- | :--- | :--- |
| 1 | `UC-01` Mengelola Data Produk/Jasa | Validasi tipe usaha, CRUD katalog, isolasi role partner |
| 2 | `UC-02` Mengelola Data Pelanggan | Pencatatan pelanggan partner, validasi kontak & duplikasi |
| 3 | `UC-03` Mengelola Permintaan Jasa | Penerimaan form M5 (`K-06`), antrean status Baru, lanjut buat penawaran |
| 4 | `UC-04` Membuat Penawaran | Pembuatan draf penawaran jasa, kalkulasi total, unduh PDF, kirim WhatsApp |
| 5 | `UC-05` Menyetujui Penawaran | Partner menandai persetujuan customer dari WhatsApp (`Terkirim` → `Disetujui`) |
| 6 | `UC-06` Membuat Invoice | Konversi penawaran Disetujui menjadi invoice berkode lacak 8 digit & kirim WA |
| 7 | `UC-07` Membayar Invoice | Pembayaran Midtrans Snap via halaman Lacak M5 & webhook SHA-512 buat order Baru |
| 8 | `UC-08` Memperbarui Status Order | Transisi status order satu arah: `Baru` → `Diproses` → `Selesai` (final) |
| 9 | `UC-09` Melihat Status Order | Pelacakan status invoice & progres order tanpa login memakai kode lacak 8 digit |

---

# 3. Proses Bisnis Usulan (To-Be) & Arsitektur Sistem

## 3.1 Alur Proses Bisnis Dua Jalur Masuk (Jalur Produk M5 & Jalur Jasa Permintaan → Penawaran)

Transaksi penjualan masuk melalui dua jalur sesuai tipe usaha partner, dan customer tidak perlu login. Jalur produk: customer checkout dari katalog M5 dan M4 menerbitkan invoice beserta kode lacak (`K-04`). Jalur jasa: customer mengisi form permintaan di M5 (`K-06`), partner jasa membuat penawaran, mengirim PDF-nya lewat WhatsApp, mencatat persetujuan customer, lalu membuat invoice berkode lacak dan mengirimkannya lewat WhatsApp. Kedua jalur bertemu di halaman Lacak pesanan M5: customer membayar lewat Midtrans, invoice menjadi Lunas dan order Baru terbentuk, lalu partner memproses order sampai Selesai.

```mermaid
flowchart TD
  subgraph JalurProduk ["Jalur 1: Produk (Checkout M5)"]
    P1["Customer Checkout Produk di M5 (Tanpa Login)"] --> P2["M4 Terbitkan Invoice Belum Lunas + Kode Lacak 8 Digit (K-04)"]
  end
  subgraph JalurJasa ["Jalur 2: Jasa (Permintaan → Penawaran)"]
    J1["Customer Isi Form Permintaan Jasa di M5 (K-06)"] --> J2["Partner Jasa Buka Permintaan & Buat Penawaran (Draf)"]
    J2 --> J3["Partner Unduh PDF & Kirim ke WhatsApp (Terkirim)"]
    J3 --> J4["Customer Setuju via WA → Partner Tandai Disetujui"]
    J4 --> J5["Partner Buat Invoice Belum Lunas + Kode Lacak 8 Digit & Kirim WA"]
  end
  P2 --> L1["Customer Buka Halaman Lacak Pesanan M5 dengan Kode Lacak (K-07)"]
  J5 --> L1
  L1 --> M1["Customer Klik Bayar Sekarang → Midtrans Sandbox"]
  M1 --> M2["Webhook Valid (SHA-512): Invoice Lunas & Order Baru Terbentuk"]
  M2 --> O1["Partner Proses Order: Baru → Diproses → Selesai"]
```

*Diagram 3.1 — Alur Proses Bisnis To-Be Modul 4: Jalur Produk (Checkout M5) dan Jalur Jasa (Permintaan → Penawaran)*

## 3.2 Arsitektur Teknis Aplikasi Full-Stack (Next.js App Router & Supabase)

Modul 4 diimplementasikan sebagai aplikasi Next.js 16 Full-Stack (App Router) dengan TypeScript Strict Mode, Prisma ORM v7, dan Supabase PostgreSQL 17. Pembagian lapisan arsitektur dirancang sebagai berikut:

- **Lapisan Middleware & Otentikasi (`src/proxy.ts` & `src/lib/auth.ts`):** Memproteksi endpoint manajemen internal Partner & Administrator dengan Bearer JWT M1 (`role`, `partner_id`, izin `m4.*`), mengizinkan komunikasi lintas modul (`K-04` Checkout M5, `K-06` Permintaan Jasa M5, `K-07` Lacak pesanan M5, `K-03` Dashboard M2) via `X-Service-Key`, serta membuka rute publik terbatas untuk Webhook Midtrans (verifikasi SHA-512). Customer tidak memakai JWT; akses datanya hanya lewat kode lacak dengan *rate limit*.
- **Lapisan Antarmuka Pengguna Adaptif (`src/app/` & `src/components/`):** Mengimplementasikan halaman Katalog Produk/Jasa, Pelanggan, Permintaan, Penawaran (termasuk unduh PDF dan Tandai disetujui), Invoice, dan Order untuk Partner, sesuai Panduan UI Bersama v1.0 dengan batas ukuran file `< 400` baris. Halaman Lacak pesanan untuk customer berada di M5 dan memakai API Lacak M4.
- **Lapisan Service Domain (`src/lib/services/`):** Memisahkan logika bisnis murni (`calculation.service.ts`, `product.service.ts`, `customer.service.ts`, `quotation.service.ts`, `quotation-convert.ts`) dari HTTP Route Handlers agar mudah diuji secara terisolasi.

## 3.3 Class Diagram (Boundary–Control–Entity)

Class diagram BCE memetakan setiap use case ke kelas boundary (halaman/form), kelas control (controller/service), dan kelas entity yang dipakai. Entity dipetakan ke tabel Supabase: `ProdukJasa → products_services`, `Pelanggan → customers` (memuat `partner_id` dan berelasi dengan Partner M3), `Permintaan → service_requests`, `Penawaran → quotations`, `PenawaranItem → quotation_items`, `Invoice → invoices`, `Order → orders`, `OrderItem → order_items`. `HalamanLacakPesanan` berada di M5 dan dipakai `UC-07` serta `UC-09`. Partner (M3), Payment Gateway, dan WhatsApp adalah sistem luar.


## 3.4 Sequence Diagram per Use Case

Ringkasan interaksi pesan antara aktor, boundary, control, entity, dan sistem luar pada setiap use case:

| No | Use Case | Komponen yang Terlibat |
| :--- | :--- | :--- |
| 1 | `UC-01` Mengelola Data Produk/Jasa | `ProductView` ↔ `ProductService` ↔ `products_services` |
| 2 | `UC-02` Mengelola Data Pelanggan | `CustomerView` ↔ `CustomerService` ↔ `customers` |
| 3 | `UC-03` Mengelola Permintaan Jasa | `M5 Form` ↔ `ServiceRequestService` ↔ `service_requests` |
| 4 | `UC-04` Membuat Penawaran | `QuotationView` ↔ `QuotationService` ↔ `quotations`, PDF & WhatsApp |
| 5 | `UC-05` Menyetujui Penawaran | `QuotationView` ↔ `QuotationService` ↔ `quotations` |
| 6 | `UC-06` Membuat Invoice | `InvoiceView` ↔ `InvoiceService` ↔ `invoices` & WhatsApp |
| 7 | `UC-07` Membayar Invoice | `HalamanLacakPesanan (M5)` ↔ `Midtrans API` ↔ `WebhookHandler` ↔ `invoices` & `orders` |
| 8 | `UC-08` Memperbarui Status Order | `OrderView` ↔ `OrderService` ↔ `orders` |
| 9 | `UC-09` Melihat Status Order | `HalamanLacakPesanan (M5)` ↔ `TrackService` ↔ `invoices` & `orders` |

---

# 4. Aturan Bisnis (BR-01 s/d BR-14), Kalkulasi & Siklus Status

## 4.1 Daftar Lengkap Aturan Bisnis Resmi (BR-01 s/d BR-14) & Implementasi Sistem

Tabel berikut menetapkan 14 Aturan Bisnis (*Business Rules*) dari dokumen BRD beserta mekanisme penegakannya di lapisan UI, API Backend, dan Database Supabase:

| ID Aturan | Pernyataan Aturan Bisnis (BRD) | Implementasi Teknis pada UI, API Backend & Database |
| :--- | :--- | :--- |
| `BR-01` | Partner memilih satu tipe usaha, produk atau jasa, saat mendaftar. | Sistem membaca atribut `tipe_usaha` milik `partner_id` (melalui integrasi M3 atau stub profil partner di M4). |
| `BR-02` | Setiap item mewarisi tipe usaha partner pemiliknya; item dengan tipe lain ditolak. | Untuk Partner: `partner_id` diambil dari JWT (nilai di payload diabaikan) dan `type` wajib sesuai `tipe_usaha` partner. Untuk Administrator: `partner_id` wajib ada di payload dan tervalidasi di M3 (kosong/tidak ditemukan dibalas `422`), tipe item otomatis mengikuti `tipe_usaha` partner, serta `partner_id` tidak dapat diganti saat ubah item. |
| `BR-03` | Partner hanya melihat menu, form, dan data miliknya (termasuk pelanggan milik partnernya); Administrator hanya mengelola data produk/jasa dan pelanggan milik semua partner (`UC-01`, `UC-02`) dengan memilih partner pemilik saat input, tanpa akses ke permintaan, penawaran, invoice, dan order. | Query Prisma pada seluruh service (termasuk `customers`) otomatis menambahkan filter `WHERE partner_id = auth.partner_id` untuk role Partner. Role Admin hanya diizinkan pada endpoint `/products` dan `/customers` (lintas partner, wajib menyertakan `partner_id` saat tambah; tidak ditemukan di M3 dibalas `422`). Pada **FE**, rute `/permintaan`, `/penawaran`, `/invoice`, `/invoice/lihat/[id]`, `/order`, dan `/order/lihat/[id]` (terlindungi via `RouteAccessGuard` di `layout.tsx`) me-redirect role Admin ke halaman Katalog dengan pesan *"Anda tidak memiliki akses ke halaman ini"*. Pada **BE**, seluruh endpoint transaksi (`/service-requests`, `/quotations/*`, `/invoices/*`, `/orders/*`) wajib menolak role Admin dengan HTTP `403`. |
| `BR-04` | Data produk, jasa, atau pelanggan yang kolom wajibnya kosong ditolak. | Divalidasi ganda dengan form validation di Frontend dan skema Zod/service di Backend (HTTP `422` dengan pesan `"Data belum lengkap"`). Pada master pelanggan, kolom wajib cukup **Nama** dan **Nomor WhatsApp** dengan format tunggal Indonesia **`+62`** (10–14 digit termasuk kode negara `62`, diawali `+62 81`–`+62 89`; `email` opsional dan tidak harus unik, `address` opsional dan hanya wajib saat checkout produk `BR-11`). |
| `BR-05` | Ganti tipe usaha lewat pengajuan di M3 dan verifikasi admin, ditolak selama ada order Baru atau Diproses; item tipe lama dinonaktifkan, tidak dihapus. | Penghapusan fisik ditolak bila item memiliki histori transaksi; sistem memakai flag `is_active = false` pada tabel `products_services`. |
| `BR-06` | Penawaran dibuat dari permintaan customer (Draf), dikirim PDF lewat WhatsApp (Terkirim), boleh direvisi selama belum Disetujui, dan menjadi Disetujui saat partner mencatat persetujuan customer lewat WhatsApp. | Hanya 3 status (`DRAFT`, `SENT`, `APPROVED` pada target v4.2 / `'draf'`, `'terkirim'`, `'disetujui'` pada aktual `develop` — tanpa status `Ditolak` dan tanpa fitur hapus `Draf`). Harga satuan terisi default dari katalog dan boleh diedit Partner pada `quotation_items.unit_price` tanpa mengubah harga katalog. `PUT /quotations/[id]` mengizinkan revisi saat `DRAFT`/`draf` (tetap draf) maupun `SENT`/`terkirim` (kembali ke draf, `sent_at` dikosongkan, wajib unduh PDF & kirim ulang) dan menolak `APPROVED`/`disetujui` dengan `422 QUOTATION_LOCKED`. `GET /quotations/[id]/pdf` menghasilkan PDF; `POST /quotations/[id]/send-whatsapp` mengubah ke terkirim + `sent_at`; `POST /quotations/[id]/approve` mengubah terkirim → disetujui + `approved_at`. |
| `BR-07` | Invoice hanya dibuat dari penawaran Disetujui atau dari checkout M5 (lolos validasi stok), berstatus Belum lunas, memiliki jatuh tempo default 7 hari kalender, dan memuat kode lacak 8 digit acak yang unik; order belum dibuat pada tahap ini. | `POST /quotations/[id]/convert` dan `POST /checkouts` membuat `invoices` (`UNPAID`) dengan `due_date = invoice_date + 7 hari` dan `tracking_code` (`NOT NULL UNIQUE`); convert menolak status selain `APPROVED` (`422 QUOTATION_NOT_APPROVED`); checkout menolak jumlah melebihi stok (`422 STOCK_INSUFFICIENT`, tanpa mengurangi stok otomatis). Lewat jatuh tempo tidak mengubah status (tetap `UNPAID`, hanya penanda visual merah `"Lewat jatuh tempo"` di UI; tidak ada status `Kedaluwarsa`) dan customer tetap dapat membayar. Tidak ada baris `orders` yang dibuat pada tahap ini. |
| `BR-08` | Status Lunas hanya diubah oleh notifikasi gateway yang valid, dan saat itu sistem membuat order Baru; pembayaran gagal tidak mengubah status dan tidak membuat order. | Hanya webhook Midtrans dengan signature SHA-512 sah dan status `settlement`/`capture` yang dapat mengubah `invoices.status` menjadi `PAID`; dalam `prisma.$transaction` yang sama dibuat `orders` (`NEW` di DB / `baru` di API) beserta `order_items` dari `invoice_items`, lalu `invoices.order_id` diisi. |
| `BR-09` | Order hanya ada setelah invoice Lunas; statusnya bergerak Baru → Diproses → Selesai; Selesai bersifat final; setiap perubahan dicatat waktunya. | Service order memblokir transisi mundur atau perubahan dari status `COMPLETED` (`selesai` di API), serta selalu memperbarui `orders.status_updated_at`. Order hanya dibuat oleh webhook pelunasan. |
| `BR-10` | Customer tidak memakai akun; data pesanan hanya dapat dibuka dengan kode lacak pada invoice, dan yang tampil hanya status invoice, status order, dan waktu perubahan terakhir. | Tidak ada endpoint `/me/...` dan tidak ada JWT customer. `GET /track/[kode]` hanya mengembalikan data ringkas (nomor invoice, nama partner, total, status invoice, status order, waktu perubahan) tanpa PII (`customer_name`, `phone`, `email`, `address`/`shipping_address`); kode salah dibalas `404 TRACKING_CODE_NOT_FOUND` dan percobaan dibatasi *rate limit* (`429 TOO_MANY_REQUESTS`, kunci berbasis `X-Forwarded-For` / `tracking_code` di balik `X-Service-Key` M5). |
| `BR-11` | Checkout produk wajib menyertakan nama, nomor WhatsApp, alamat pengiriman, serta jumlah tidak melebihi stok; form permintaan jasa wajib menyertakan nama dan nomor WhatsApp. | Validasi Zod: payload checkout produk (`K-04`) wajib `customer_name`, `phone`, `address`, dan jumlah item tidak melebihi `products_services.stock` (`422 STOCK_INSUFFICIENT`; stok tidak dikurangi otomatis dan dikelola manual oleh Partner); payload permintaan jasa (`K-06`) wajib `customer_name` dan `phone` dengan pola `/^[+0-9\s-]{8,20}$/`. |
| `BR-12` | Setiap dokumen bernomor unik: permintaan `PMT-`, penawaran `PNW-`, invoice `INV-`, order `ORD-`; kode lacak berupa 8 digit acak (bukan berurutan) yang unik per invoice. | Tabel `document_sequences` menghasilkan nomor atomik per `(document_type, period)`: `PMT-YYYYMM-XXXX`, `PNW-...`, `INV-...`, `ORD-...`. Kode lacak dibuat dengan `crypto.randomInt` (8 digit), diulang bila bentrok; `invoices.tracking_code` bertanda `UNIQUE`. |
| `BR-13` | Menu Permintaan dan Penawaran hanya untuk partner jasa; penawaran hanya berisi jasa; satu permintaan hanya punya satu penawaran. | Endpoint `/service-requests` dan `/quotations` hanya aktif bila `tipe_usaha` partner = `SERVICE` (`403` untuk `PRODUCT`); item penawaran divalidasi `type = SERVICE`; `quotations.service_request_id` bertanda `UNIQUE`. |
| `BR-14` | Permintaan dari M5 hanya tampil di partner tujuan, berstatus Baru lalu Sudah ditawarkan setelah penawarannya disimpan. | `POST /service-requests` menyimpan status `NEW` dengan `partner_id` tujuan; `GET /service-requests` memfilter `partner_id = auth.partner_id`; status diubah ke `QUOTED` saat penawaran disimpan, dalam transaksi yang sama. |

## 4.2 Resolusi 4 Poin Penyelarasan Kritis antara BRD dan Implementasi Teknis PRD

> **KEPUTUSAN ARSITEKTUR RESMI UNTUK MENYELARASKAN BRD, UI, API & DATABASE SUPABASE**
>
> **1. Resolusi Tampilan SKU Otomatis, Stok, & Penghapusan PPN di UI (`BRD TB-06` & Lingkup BRD):**
> - **Aturan di Lapisan UI:** Tidak ada input SKU manual pada formulir Tambah maupun Ubah baik untuk Partner Produk maupun Partner Jasa (SKU dibuat otomatis oleh sistem). Pada Partner Produk, SKU tampil *read-only* di tabel katalog, halaman detail, dan PDF katalog. Pada Partner Jasa, seluruh komponen UI (`ProductTableCard.tsx`, `ProductFormView.tsx`, `ProductDetailView.tsx`, dan PDF katalog) menyembunyikan kolom Stok, SKU (`SRV-...`), dan Berat. Di seluruh halaman (Katalog, Penawaran, Invoice, Order, PDF penawaran), input/kolom PPN dan baris "Pajak" disembunyikan serta teks `"PPN 11%"`, `"buku besar 4-4000"`, dan `"Pengaturan Finansial"` dihapus.
> - **Aturan di Backend & Database:** Sistem men-generate `sku` otomatis baik untuk Produk (`PRD-...`) maupun Jasa (`SRV-...`) — termasuk fallback generator `PRD-YYYYMM-XXXX` / `SRV-YYYYMM-XXXX` di `product.schema.ts` bila payload tidak menyertakan `sku`, serta `stock = 0` untuk Jasa. Kolom pajak di DB tetap ada tetapi selalu bernilai `0` (`tax_rate = 0`, `tax_amount = 0`, `tax_rate_id = NULL`), dan tabel `tax_rates` dibiarkan kosong.
>
> **2. Customer tanpa Akun, Penawaran PDF, Revisi Harga & Kode Lacak (`BR-06`, `BR-07`, `BR-10`, `BR-12`):**
> - Customer tidak mendaftar dan tidak login: peran Customer dihapus dari RBAC M4, `customers.user_id` dihapus, serta seluruh halaman dan endpoint `/me/...` dihapus. Checkout produk (`K-04`) dan form permintaan jasa (`K-06`) dari M5 melakukan *upsert* pelanggan berdasarkan `(partner_id, phone)` (`U-03`).
> - Penawaran dibuat dari satu permintaan (`service_request_id UNIQUE`), hanya memiliki 3 status (`Draf`, `Terkirim`, `Disetujui` — tanpa status `Ditolak` dan tanpa fitur hapus `Draf`), harga satuan terisi default dari katalog dan boleh diedit Partner tanpa mengubah katalog, diunduh sebagai PDF, dan dikirim lewat `wa.me`. Selama belum Disetujui, penawaran boleh direvisi via `PUT /quotations/[id]` (revisi saat `SENT` mengembalikan ke `DRAFT` & mengosongkan `sent_at` agar PDF dikirim ulang; status `APPROVED` terkunci `422 QUOTATION_LOCKED`). Persetujuan dicatat Partner via `POST /quotations/[id]/approve`.
> - Setiap invoice memuat jatuh tempo default 7 hari kalender dan `tracking_code` 8 digit acak (`NOT NULL UNIQUE`). Customer membayar (`UC-07`) dan memantau pesanan (`UC-09`) di halaman Lacak pesanan M5 (`GET /track/[kode]`, `POST /track/[kode]/payments`).
>
> **3. Isolasi Pelanggan per Partner, Stub Partner M3 & Form Admin (`BR-02`, `BR-03`, `BR-04`, `U-03`):**
> - Tabel `customers` menambahkan `partner_id` (`UUID NOT NULL`, ref M3) dengan `UNIQUE (partner_id, phone)` tanpa tabel `partner_customers`; `email` dan `address` opsional.
> - Sebelum API M3 siap, daftar partner terverifikasi dibaca lewat **satu pintu akses** (mis. `partnerService.listVerified()`) dari stub `partner_profiles` lokal hanya-baca di M4 (kolom minimal: `partner_id`, `nama_usaha`, `tipe_usaha`, status verifikasi) dengan `partner_id` yang cocok dengan token JWT dummy partner. Saat API M3 siap, cukup isi fungsi tersebut yang diganti.
> - Pada form Tambah Katalog dan Pelanggan versi Administrator, dropdown **"Partner pemilik"** (partner terverifikasi M3) wajib dipilih di urutan pertama; pada mode ubah Katalog maupun Pelanggan, dropdown Partner pemilik dikunci (`PUT` mengabaikan `partner_id`). Fitur Impor CSV katalog ditiadakan sesuai desain Figma.
>
> **4. Order setelah Lunas, Penyeragaman Status & Pengelolaan Stok (`BR-08`, `BR-09`, `BR-11`, `U-01`):**
> - Pembuatan invoice tidak membuat order. Webhook Midtrans yang valid mengubah invoice menjadi `PAID` dan membuat order `NEW` (`baru` di API) dalam satu transaksi; `orders.status` di DB diseragamkan menjadi `NEW` / `PROCESSING` / `COMPLETED`. Karena seluruh order di halaman Order sudah berstatus invoice `Lunas`, state tombol `Proses order` terkunci tidak diperlukan lagi.
> - Stok produk dikelola manual oleh Partner di halaman Katalog (tidak dikurangi otomatis saat checkout/lunas); `POST /checkouts` hanya memvalidasi jumlah terhadap stok saat ini dan menolak dengan `422 STOCK_INSUFFICIENT` bila melebihi stok.

## 4.3 Formula Kalkulasi Finansial & Pembulatan Round-Half-Up (PRO-48)

Seluruh perhitungan harga pada Modul 4 dikelola oleh [`src/lib/services/calculation.service.ts`](../src/lib/services/calculation.service.ts) dengan tipe data database `DECIMAL(15,2)` (tanpa *floating-point error*) dan pembulatan *Round-Half-Up* per baris:

Sesuai lingkup BRD (pajak penjualan di luar lingkup), pada rilis ini nilai pajak selalu `0` (`tax_rate = 0`, `tax_amount = 0`, `tax_rate_id = NULL`), sehingga baris "Pajak" tidak ditampilkan di UI dan total sama dengan subtotal dikurangi diskon:

```text
gross_subtotal   = roundHalfUp(quantity * unit_price)
applied_discount = min(roundHalfUp(discount_amount), gross_subtotal)
subtotal (net)   = roundHalfUp(gross_subtotal - applied_discount)
tax_amount       = 0.00                                         // Pajak di luar lingkup BRD (selalu 0 di DB)
total_amount     = subtotal                                     // subtotal + 0.00
```

## 4.4 Matriks Status Dokumen: Pemetaan Database, API & Badge UI

| Objek Dokumen | Nilai di Database (Supabase) | Nilai di Kontrak API | Label Tampilan UI (BRD & Dokumen PPL) | Warna Badge UI (Panduan UI v1.0) | Aturan Transisi & Validasi Bisnis |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Permintaan**<br>(`service_requests.status`) | `NEW` / `QUOTED` *(target v4.2)*<br>`baru` / `sudah_ditawarkan` *(aktual `develop`)* | `baru`<br>`sudah_ditawarkan` | Baru<br>Sudah ditawarkan | Biru Muda<br>Abu-abu | Permintaan dari form M5 berstatus Baru dan hanya tampil di partner tujuan (`BR-14`). Berubah menjadi Sudah ditawarkan saat penawarannya disimpan; satu permintaan hanya punya satu penawaran (`BR-13`). |
| **Quotation**<br>(`quotations.status`) | `DRAFT` / `SENT` / `APPROVED` *(target v4.2)*<br>`draf` / `terkirim` / `disetujui` *(aktual `develop`)* | `draf`<br>`terkirim`<br>`disetujui` | Draf<br>Terkirim<br>Disetujui | Abu-abu<br>Kuning<br>Hijau | Draf saat disimpan dari permintaan; Terkirim saat partner mengunduh PDF dan menekan Kirim ke WhatsApp (`POST /quotations/[id]/send-whatsapp`); boleh direvisi selama belum Disetujui (edit saat Terkirim mengembalikan status ke Draf & mengosongkan `sent_at`); Disetujui saat partner mencatat persetujuan customer lewat WhatsApp dan setelah itu terkunci (`BR-06`). Hanya Disetujui yang dapat dikonversi menjadi invoice (`BR-07`). |
| **Invoice**<br>(`invoices.status`) | `UNPAID`<br>`PAID` *(PRO-56 juga menerima transisi `belum_lunas`/`lunas`)* | `belum_lunas`<br>`lunas` | Belum lunas<br>Lunas | Kuning<br>Hijau | Terbit dari quotation Disetujui atau checkout M5 dengan status Belum lunas, jatuh tempo default 7 hari kalender, dan kode lacak 8 digit (`BR-07`, `BR-12`). Bila melewati jatuh tempo, status tetap Belum lunas (tanpa status Kedaluwarsa; UI menampilkan teks merah `"Lewat jatuh tempo"` pada kolom Jatuh Tempo) dan customer tetap dapat membayar. Berubah ke Lunas otomatis hanya dari webhook Midtrans yang valid (`BR-08`). Di halaman Lacak, invoice Belum lunas tampil sebagai "Menunggu pembayaran". |
| **Order**<br>(`orders.status`) | `NEW` / `PROCESSING` / `COMPLETED` *(target v4.2)*<br>`baru` / `diproses` / `selesai` *(aktual `develop`)* | `baru`<br>`diproses`<br>`selesai` | Baru<br>Diproses<br>Selesai | Kuning<br>Biru Muda<br>Hijau | Dibuat otomatis (`NEW` di DB / `baru` di API) saat invoice menjadi Lunas (`BR-08`, `U-01`). Bergerak satu arah: `NEW` → `PROCESSING` → `COMPLETED` (`BR-09`); setiap perubahan mencatat `status_updated_at`; `COMPLETED` bersifat final. |
| **Produk / Jasa**<br>(`products_services`) | `is_active = true \| false`<br>`type: PRODUCT \| SERVICE` | `is_active: true \| false`<br>`type: "PRODUCT" \| "SERVICE"` | Aktif / Nonaktif<br>Produk / Jasa | Hijau (Aktif)<br>Abu-abu (Nonaktif) | Mewarisi tipe usaha Partner (`BR-02`). Untuk tipe Jasa, kolom Stok, SKU, dan Berat disembunyikan di UI (`TB-06`). |

## 4.5 Ketentuan Teknis Khusus: Kolom Stock/Unit & Format WhatsApp

| Aspek Spesifikasi | Ketetapan Resmi & Aturan Implementasi Lintas Peran (FE, BE, DBA, QA) |
| :--- | :--- |
| **1. Kolom `unit`, `stock`, dan Auto-SKU pada Tabel `products_services`** | - **Mandat Migrasi DBA:** Tabel `products_services` menyertakan kolom `unit VARCHAR(20) NOT NULL DEFAULT 'pcs'` dan `stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0)`.<br>- **Perilaku UI vs Backend berdasarkan Tipe Usaha (`TB-06`):** Kode `sku` **dibuat otomatis oleh sistem** untuk Produk (`PRD-...`) maupun Jasa (`SRV-...`) tanpa input SKU manual pada formulir. Pada Partner Produk, `sku` tampil *read-only* di tabel/detail/PDF sedangkan `stock` dan `unit` dikelola penuh. Pada Partner Jasa, kolom `stock`, `sku`, dan berat disembunyikan sepenuhnya di UI (`TC-M4US1-05`), sedangkan sistem mengisi `sku` otomatis (`SRV-...`) dan `stock = 0` di database.<br>- **Pengelolaan Stok:** Stok dikelola manual oleh Partner di halaman Katalog dan tidak dikurangi otomatis. `POST /checkouts` hanya memvalidasi jumlah terhadap stok saat ini dan menolak dengan `422 STOCK_INSUFFICIENT` bila melebihi stok. |
| **2. Format Nomor Telepon / WhatsApp Pelanggan (`customers.phone`) & Templat WA Invoice** | - **Aturan Format & Validasi (Format Tunggal `+62`):** Seluruh input formulir master pelanggan (FE) dan validasi API `/customers` (BE) menggunakan **satu format tunggal WhatsApp Indonesia `+62`** dengan prefix `+62` terkunci, diawali kode operator `81`–`89` (`+628[1-9]...`), panjang **10–14 digit** termasuk kode negara `62`, tampilan **`+62 812 3456 7890`**, dan disimpan kanonis tanpa spasi/strip (`+6281234567890`). Pada payload integrasi antarmodul M5 (`K-04` / `K-06`), nomor masuk tetap dinormalisasi lintas format saat pencocokan `(partner_id, phone)`.<br>- **Peran pada Penawaran dan Invoice (`BR-11`, `UC-04`, `UC-06`):** Nomor WhatsApp dinormalisasi ke format `62...` untuk membentuk tautan `https://wa.me/62...?text=...` saat Partner menekan Kirim ke WhatsApp. Pesan WhatsApp invoice menyertakan No. Invoice, Total, Kode Lacak 8 digit, serta URL halaman Lacak dari konfigurasi `M5_TRACK_URL` (usulan `https://<domain-M5>/lacak?kode=XXXXXXXX`); bila `M5_TRACK_URL` belum dikonfigurasi, otomatis diganti teks petunjuk *"Buka menu Lacak pesanan di Araya Business Hub dan masukkan kode lacak di atas."*.<br>- **Peran pada Data Pelanggan (`U-03`):** Pasangan `(partner_id, phone)` menjadi kunci pencocokan (*upsert*) customer tanpa akun per partner (`UNIQUE (partner_id, phone)`), sehingga nomor sama di dua partner tersimpan terpisah. |

---

# 5. Desain Skema Database Aktual (Supabase PostgreSQL 17)

## 5.1 Arsitektur Koneksi Database (Supabase Cloud & Docker Lokal)

Basis data Modul 4 menggunakan PostgreSQL 17 yang dikelola melalui Prisma ORM v7 (`@prisma/adapter-pg`) dengan sumber kebenaran tunggal pada berkas [`prisma/schema.prisma`](../prisma/schema.prisma):

| Lingkungan Database | Port & Mekanisme Koneksi | Variabel Environment (`.env`) | Kegunaan Utama |
| :--- | :--- | :--- | :--- |
| **Supabase Cloud — Transaction Pooler** | Port `6543` (Supavisor / `pgbouncer=true`) | `DATABASE_URL` | Koneksi aplikasi runtime saat berjalan di staging/production Vercel agar tahan terhadap lonjakan koneksi *serverless*. |
| **Supabase Cloud — Direct Session** | Port `5432` (Direct Connection) | `DIRECT_URL` | Digunakan khusus oleh Prisma CLI untuk menjalankan migrasi skema (`npx prisma migrate`) dan introspeksi (`db pull`). |
| **Docker Compose — PostgreSQL 17 Lokal** | Port `5433` (`127.0.0.1:5433`, container `araya-postgres`) | `DATABASE_URL` & `DIRECT_URL` lokal | Pengembangan lokal offline dan eksekusi *automated integration test* (`npm test`) tanpa membebani kuota cloud. |

> **SINKRONISASI SKEMA SUPABASE TERHADAP ATURAN BISNIS BRD (`TB-01` s/d `TB-07` & `BR-01` s/d `BR-14`)**
> 1. **Tabel `products_services` & Aturan Partner Jasa (`TB-06`):** Menyimpan item Produk (`type = PRODUCT`) maupun Jasa (`type = SERVICE`). `sku` dibuat otomatis oleh sistem (`PRD-...` untuk Partner Produk dan `SRV-...` untuk Partner Jasa; tidak ada input SKU manual pada formulir).
> 2. **Tabel `customers` tanpa Akun & Isolasi per Partner (`BR-03`, `BR-10`, `U-03`):** `[aktual develop]` masih memuat `user_id`, `email UNIQUE NOT NULL`, dan `phone UNIQUE` tanpa `partner_id`. `[target v4.2]` menambahkan `partner_id` (`UUID NOT NULL`, ref `partner_profiles`, migrasi 3 langkah: nullable → backfill → `SET NOT NULL`) dengan `UNIQUE (partner_id, phone)` (tanpa tabel `partner_customers`), menghapus `customers_email_key`, `customers_phone_key`, dan `user_id`, serta menjadikan `email` dan `address` opsional (alamat wajib hanya saat checkout produk, `BR-11`).
> 3. **Tabel `service_requests` (`BR-13`, `BR-14`):** `[aktual develop]` (sejak `PRO-302`) memakai kolom `customer_phone`, `customer_email`, `description`, `customer_user_id`, `status` default `'baru'` dan belum memiliki `request_number` maupun `product_service_id`. `[target v4.2]` menambahkan `request_number` (`PMT-...`, `UNIQUE`), `product_service_id`, menjadikan `customer_email` opsional, menghapus `customer_user_id`, serta menyeragamkan status ke `NEW` → `QUOTED`.
> 4. **Tabel `quotations` (`BR-06`):** `[aktual develop]` memakai status lowercase `'draf' | 'terkirim' | 'disetujui'` (`default 'draf'`) dengan `service_request_id` nullable (`UNIQUE`). `[target v4.2]` menyeragamkan status DB ke `DRAFT` → `SENT` → `APPROVED` (`default 'DRAFT'`; nilai API tetap `'draf' | 'terkirim' | 'disetujui'`) dengan waktu `sent_at` dan `approved_at`, serta mewajibkan `service_request_id` terisi untuk setiap penawaran dari permintaan jasa.
> 5. **Tabel `invoices`, `payments`, `webhook_events` & Kode Lacak (`BR-07`, `BR-08`, `BR-12`, `PRO-56`):** Tabel `payments` dan `webhook_events` sudah aktif di `develop` (PR #96) dengan `fk_payments_invoice (ON DELETE RESTRICT)` dan partial unique index `uq_webhook_events_valid_tx_status` untuk idempotensi webhook Midtrans. `[target v4.2]` menambahkan kolom `invoices.tracking_code CHAR(8) UNIQUE` (8 digit acak) untuk halaman Lacak pesanan M5.
> 6. **Relasi `invoices` dan `orders` (`TB-07`, `BR-08`, `U-01`):** Invoice terbit lebih dulu dengan `order_id NULL`; order dibuat oleh webhook pelunasan dan `invoices.order_id` diisi pada transaksi yang sama (`[aktual develop]` `orders.status` masih `'baru' | 'diproses' | 'selesai'`; `[target v4.2]` diseragamkan menjadi `'NEW' | 'PROCESSING' | 'COMPLETED'`).
> 7. **Tabel `partner_profiles` (`PRO-305`, Mitigasi M3):** `[aktual develop]` sudah aktif dengan kolom `partner_id`, `user_id`, `tipe_usaha`, `is_verified`. `[target v4.2]` menambahkan kolom `nama_usaha` agar selaras dengan stub satu pintu `partnerService.listVerified()` pada Bab 4.2 & 7.3 sebelum API M3 tersedia.

## 5.2 Diagram Relasi Entitas (Entity Relationship Diagram)

Skema basis data Modul 4 terdiri atas **14 tabel aktual** pada Supabase PostgreSQL 17 (`prisma/schema.prisma` di branch `develop`, termasuk `partner_profiles`, `service_requests`, serta `payments` dan `webhook_events` dari `PRO-56` / PR #96). Keterangan pada Kamus Data di bawah: `[aktual develop]` menandakan kondisi kolom/constraint pada `prisma/schema.prisma` di branch `develop` saat ini, `[target v4.2]` / `[baru]` menandakan tambahan target migrasi v4.2 (Skrip 5.1), dan `[ubah]` menandakan penyesuaian definisi dari `develop` menuju target v4.2.

## 5.3 Kamus Data (Data Dictionary) Seluruh Tabel Database

| Nama Tabel | Daftar Kolom & Tipe Data PostgreSQL | Constraint, Relasi Foreign Key & Aturan BRD |
| :--- | :--- | :--- |
| **1. `customers`**<br>*(Master Pelanggan)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`partner_id` (`UUID`, NOT NULL — `[target v4.2]` isolasi pelanggan per partner, ref `partner_profiles` / M3; belum ada di `develop`)<br>`user_id` (`UUID`, NULL — `[aktual develop]` masih ada; `[ubah]` dihapus pada migrasi v4.2 karena customer tanpa akun)<br>`name` (`VARCHAR(150)`, NOT NULL)<br>`email` (`VARCHAR(255)`, `[aktual develop]` `NOT NULL UNIQUE` → `[target v4.2]` `NULL`, opsional & tidak harus unik)<br>`phone` (`VARCHAR(20)`, NOT NULL — Format tunggal WhatsApp Indonesia `+62`, 10–14 digit termasuk kode negara `62`, contoh `+6281234567890`)<br>`address` (`TEXT`, NULL — opsional; wajib untuk checkout produk sesuai `BR-11`)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **Constraint `[aktual develop]`:** `UNIQUE (email)`, `UNIQUE (phone)`, `INDEX idx_customers_user_id`.<br>- **Constraint `[target v4.2]`:** `UNIQUE COMPOSITE (partner_id, phone)` (`uq_customers_partner_phone`), `FK fk_customers_partner → partner_profiles(partner_id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`), `INDEX idx_customers_partner_id`; constraint lama `customers_email_key`, `customers_phone_key`, dan kolom `user_id` dihapus (tabel `partner_customers` tidak dipakai).<br>- Customer tidak memiliki akun; *upsert* dari M5 dicocokkan berdasarkan `(partner_id, phone)` (`U-03`).<br>- **Relasi (1:N):** `service_requests`, `quotations`, `orders`, `invoices`. |
| **2. `tax_rates`**<br>*(Master Tarif Pajak — cadangan)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`name` (`VARCHAR(100)`, NOT NULL)<br>`rate` (`DECIMAL(5,2)`, NOT NULL)<br>`description` (`TEXT`, NULL)<br>`is_active` (`BOOLEAN`, default `true`)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **Relasi (1:N):** `products_services`<br>- **Catatan Lingkup BRD:** Dibiarkan di skema untuk pengembangan berikutnya, tidak dipakai dan tidak diisi data awal pada rilis ini (`tax_rate_id` selalu `NULL`, `tax_rate = 0`, `tax_amount = 0`). |
| **3. `products_services`**<br>*(Katalog Produk & Jasa)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`sku` (`VARCHAR(50)`, NOT NULL — dibuat otomatis oleh sistem: `PRD-...` untuk Produk, `SRV-...` untuk Jasa)<br>`name` (`VARCHAR(150)`, NOT NULL)<br>`description` (`TEXT`, NULL)<br>`type` (`VARCHAR(20)`, NOT NULL — `PRODUCT \| SERVICE` sesuai `BR-01`/`BR-02`)<br>`unit` (`VARCHAR(20)`, NOT NULL, default `'pcs'`)<br>`stock` (`INTEGER`, NOT NULL, default `0`)<br>`price` (`DECIMAL(15,2)`, NOT NULL)<br>`tax_rate_id` (`UUID`, NULL)<br>`is_active` (`BOOLEAN`, default `true` — dipakai untuk `BR-05`)<br>`partner_id` (`UUID`, NOT NULL — ref `partner_profiles` / M3)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **UNIQUE:** `sku`<br>- **FK 1:** `tax_rate_id → tax_rates(id)` (`ON DELETE RESTRICT`)<br>- **FK 2:** `partner_id → partner_profiles(partner_id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`)<br>- **CHECK:** `price >= 0 AND stock >= 0`<br>- **Aturan `TB-06` (`TC-M4US1-05`):** Untuk `type = 'SERVICE'`, kolom `sku` dan `stock` disembunyikan sepenuhnya di UI Partner Jasa. |
| **4. `quotations`**<br>*(Header Penawaran)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`quotation_number` (`VARCHAR(30)`, NOT NULL)<br>`service_request_id` (`UUID`, `[aktual develop]` `NULL UNIQUE` → `[target v4.2]` wajib terisi untuk penawaran dari permintaan)<br>`customer_id` (`UUID`, NOT NULL)<br>`partner_id` (`UUID`, NOT NULL — isolasi `BR-03`)<br>`quotation_date` (`DATE`, default `CURRENT_DATE`)<br>`valid_until` (`DATE`, NULL)<br>`status` (`VARCHAR(30)` — `[aktual develop]` default `'draf'`, nilai `'draf' \| 'terkirim' \| 'disetujui'` → `[target v4.2]` diseragamkan menjadi default `'DRAFT'`, nilai `'DRAFT' \| 'SENT' \| 'APPROVED'`; nilai API tetap `'draf' \| 'terkirim' \| 'disetujui'`) `[ubah]`<br>`subtotal`, `discount_amount`, `tax_amount`, `total_amount` (`DECIMAL(15,2)`, default `0`)<br>`notes` (`TEXT`, NULL)<br>`sent_at`, `approved_at` (`TIMESTAMPTZ(6)`, NULL)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **UNIQUE:** `quotation_number`, `service_request_id`<br>- **FK:** `customer_id → customers(id)`; `partner_id → partner_profiles(partner_id)` (`ON DELETE RESTRICT`); `service_request_id → service_requests(id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`)<br>- **Relasi (1:N):** `quotation_items`; **(0..1):** `invoices`<br>- **Aturan `BR-06` & `BR-07`:** `draf`/`DRAFT` saat disimpan, `terkirim`/`SENT` saat PDF dikirim lewat WhatsApp, `disetujui`/`APPROVED` saat partner mencatat persetujuan customer; hanya status disetujui yang boleh menjadi invoice. |
| **5. `quotation_items`**<br>*(Rincian Item Penawaran)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`quotation_id` (`UUID`, NOT NULL)<br>`product_service_id` (`UUID`, NOT NULL)<br>`description` (`TEXT`, NULL)<br>`quantity`, `unit_price`, `discount_amount`, `tax_amount`, `subtotal`, `total_amount` (`DECIMAL(15,2)`)<br>`tax_rate` (`DECIMAL(5,2)`, default `0`)<br>`created_at` (`TIMESTAMPTZ(6)`, default `now()`) | - **FK 1:** `quotation_id → quotations(id)` (`ON DELETE CASCADE`)<br>- **FK 2:** `product_service_id → products_services(id)`<br>- **CHECK:** `quantity > 0` |
| **6. `orders`**<br>*(Header Pesanan)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`order_number` (`VARCHAR(30)`, NOT NULL)<br>`customer_id` (`UUID`, NOT NULL)<br>`partner_id` (`UUID`, NOT NULL — isolasi `BR-03`)<br>`status` (`VARCHAR(20)` — `[aktual develop]` default `'baru'`, nilai `'baru' \| 'diproses' \| 'selesai'` → `[target v4.2]` diseragamkan menjadi `'NEW' \| 'PROCESSING' \| 'COMPLETED'`; API tetap `'baru' \| 'diproses' \| 'selesai'`) `[ubah]`<br>`subtotal`, `discount_amount`, `tax_amount`, `total_amount` (`DECIMAL(15,2)`, default `0`)<br>`created_at` (`TIMESTAMPTZ(6)`, default `now()`)<br>`status_updated_at` (`TIMESTAMPTZ(6)`, default `now()`) | - **UNIQUE:** `order_number`<br>- **FK:** `customer_id → customers(id)`; `partner_id → partner_profiles(partner_id)` (`ON DELETE RESTRICT`)<br>- **CHECK `[target v4.2]`:** `status IN ('NEW', 'PROCESSING', 'COMPLETED')`<br>- **Relasi (1:N):** `order_items`; **(0..1):** `invoices` (`U-01`)<br>- **Aturan `BR-09`:** Status `COMPLETED` (`selesai`) bersifat final; setiap perubahan wajib memperbarui `status_updated_at`. |
| **7. `order_items`**<br>*(Rincian Item Pesanan)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`order_id` (`UUID`, NOT NULL)<br>`product_service_id` (`UUID`, NOT NULL)<br>`quantity`, `unit_price`, `discount_amount`, `tax_amount`, `subtotal`, `total_amount` (`DECIMAL(15,2)`)<br>`tax_rate` (`DECIMAL(5,2)`, default `0`)<br>`created_at` (`TIMESTAMPTZ(6)`, default `now()`) | - **FK 1:** `order_id → orders(id)` (`ON DELETE CASCADE`)<br>- **FK 2:** `product_service_id → products_services(id)` |
| **8. `invoices`**<br>*(Header Tagihan & Bayar)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`invoice_number` (`VARCHAR(30)`, NOT NULL — nomor dokumen unik `BR-12`)<br>`tracking_code` (`CHAR(8)`, NOT NULL — `[target v4.2]` 8 digit acak untuk halaman Lacak pesanan, `BR-12`; belum ada di `develop`)<br>`quotation_id` (`UUID`, NULL)<br>`order_id` (`UUID`, NULL)<br>`customer_id` (`UUID`, NOT NULL)<br>`partner_id` (`UUID`, NOT NULL)<br>`invoice_date` (`DATE`, default `CURRENT_DATE`)<br>`due_date` (`DATE`, NULL)<br>`status` (`VARCHAR(20)`, default `'UNPAID'` — `UNPAID \| PAID`; `invoices_status_check` PRO-56 juga mengizinkan `'belum_lunas' \| 'lunas'` selama masa transisi)<br>`subtotal`, `discount_amount`, `tax_amount`, `total_amount` (`DECIMAL(15,2)`, default `0`)<br>`paid_at` (`TIMESTAMPTZ(6)`, NULL)<br>`payment_method` (`VARCHAR(50)`, NULL)<br>`snap_token` (`TEXT`, NULL)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **UNIQUE:** `invoice_number`, `quotation_id`, `order_id`, dan `tracking_code` (`[target v4.2]`)<br>- **FK 1:** `customer_id → customers(id)`<br>- **FK 2:** `quotation_id → quotations(id)` (`ON DELETE RESTRICT`)<br>- **FK 3:** `order_id → orders(id)` (`ON DELETE RESTRICT`, `NULL` sampai invoice `PAID`)<br>- **FK 4:** `partner_id → partner_profiles(partner_id)` (`ON DELETE RESTRICT`)<br>- **Relasi (1:N):** `invoice_items`, `payments`, `webhook_events`<br>- **Aturan `TB-01`, `BR-07` & `BR-08`:** Berasal dari quotation disetujui atau checkout M5; status `PAID` hanya dari webhook Midtrans valid, dan saat itu order dibuat. |
| **9. `invoice_items`**<br>*(Rincian Item Tagihan)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`invoice_id` (`UUID`, NOT NULL)<br>`product_service_id` (`UUID`, NOT NULL)<br>`description` (`TEXT`, NULL)<br>`quantity`, `unit_price`, `discount_amount`, `tax_amount`, `subtotal`, `total_amount` (`DECIMAL(15,2)`)<br>`tax_rate` (`DECIMAL(5,2)`, default `0`)<br>`created_at` (`TIMESTAMPTZ(6)`, default `now()`) | - **FK 1:** `invoice_id → invoices(id)` (`ON DELETE CASCADE`)<br>- **FK 2:** `product_service_id → products_services(id)` |
| **10. `document_sequences`**<br>*(Generator Nomor Urut)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`document_type` (`VARCHAR(20)`, NOT NULL)<br>`period` (`VARCHAR(6)`, NOT NULL — `YYYYMM`)<br>`last_number` (`BIGINT`, default `0`)<br>`updated_at` (`TIMESTAMPTZ(6)`, default `now()`) | - **UNIQUE COMPOSITE:** `uq_document_sequence (document_type, period)`<br>- Menghasilkan nomor unik `PMT-...`, `PNW-...`, `INV-...`, dan `ORD-...` secara atomik (`BR-12`). |
| **11. `service_requests`**<br>*(Permintaan Jasa — `PRO-302`)* | **Kondisi `[aktual develop]`:**<br>`id` (`UUID`, PK, default `gen_random_uuid()`)<br>`partner_id` (`UUID`, NOT NULL)<br>`customer_id` (`UUID`, NULL)<br>`customer_user_id` (`UUID`, NULL — dihapus pada `[target v4.2]`)<br>`customer_name` (`VARCHAR(150)`, NOT NULL)<br>`customer_email` (`VARCHAR(255)`, NOT NULL → opsional `NULL` pada `[target v4.2]`)<br>`customer_phone` (`VARCHAR(20)`, NOT NULL)<br>`title` (`VARCHAR(200)`, NOT NULL)<br>`description` (`TEXT`, NULL)<br>`status` (`VARCHAR(30)`, default `'baru'` — `'baru' \| 'sudah_ditawarkan'`)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`)<br>**Tambahan / Perubahan `[target v4.2]`:**<br>`request_number` (`VARCHAR(30)`, NOT NULL `UNIQUE` — `PMT-YYYYMM-XXXX`)<br>`product_service_id` (`UUID`, NULL — jasa yang diminati)<br>`status` diseragamkan ke `'NEW' \| 'QUOTED'` (API tetap `'baru' \| 'sudah_ditawarkan'`) | - **UNIQUE `[target v4.2]`:** `uq_service_requests_request_number (request_number)`<br>- **FK 1:** `partner_id → partner_profiles(partner_id)` (`ON DELETE RESTRICT ON UPDATE CASCADE`)<br>- **FK 2:** `customer_id → customers(id)` (`ON DELETE SET NULL`)<br>- **FK 3 `[target v4.2]`:** `product_service_id → products_services(id)` (`ON DELETE SET NULL`)<br>- **INDEX:** `idx_service_requests_partner_id`, `idx_service_requests_customer_user_id` (`[aktual develop]`), `idx_service_requests_product_service_id` (`[target v4.2]`)<br>- **Relasi (1:0..1):** `quotations`<br>- **Aturan `BR-13` & `BR-14`:** Hanya untuk partner bertipe jasa; status berubah ke sudah ditawarkan (`QUOTED`) setelah penawaran disimpan. |
| **12. `partner_profiles`**<br>*(Fallback / Stub Profil Partner M3 — `PRO-305`)* | **Kondisi `[aktual develop]`:**<br>`partner_id` (`UUID`, PK, default `gen_random_uuid()`)<br>`user_id` (`UUID`, NOT NULL `UNIQUE`)<br>`tipe_usaha` (`VARCHAR(20)`, NOT NULL — `'produk'` / `'jasa'`)<br>`is_verified` (`BOOLEAN`, NOT NULL, default `false`)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`)<br>**Kolom `[target v4.2]`:**<br>`nama_usaha` (`VARCHAR(150)`, NULL — ditambahkan pada migrasi v4.2 agar sinkron dengan stub satu pintu `partnerService.listVerified()` pada Bab 4.2 & 7.3 sebelum API M3 siap) | - **UNIQUE:** `user_id`<br>- **INDEX:** `idx_partner_profiles_user_id`, `idx_partner_profiles_is_verified`<br>- **Relasi (1:N):** `products_services`, `quotations`, `orders`, `invoices`, `service_requests` (`[aktual develop]`), serta `customers` (`[target v4.2]`).<br>- Digunakan sebagai fallback lokal verifikasi `tipe_usaha` & `is_verified` saat API M3 belum tersedia (`BR-01`, `BR-02`, `Risiko M3`). |
| **13. `payments`**<br>*(Sesi & Riwayat Pembayaran Midtrans Snap — `PRO-56` / PR #96)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`invoice_id` (`UUID`, NOT NULL)<br>`provider` (`VARCHAR(30)`, NOT NULL, default `'midtrans'`)<br>`midtrans_order_id` (`VARCHAR(60)`, NOT NULL `UNIQUE`)<br>`transaction_id` (`VARCHAR(100)`, NULL `UNIQUE`)<br>`amount` (`DECIMAL(15,2)`, NOT NULL, default `0`)<br>`status` (`VARCHAR(30)`, NOT NULL, default `'pending'` — `'pending' \| 'settlement' \| 'capture' \| 'deny' \| 'cancel' \| 'expire' \| 'failure'`)<br>`fraud_status` (`VARCHAR(20)`, NULL — `'accept' \| 'challenge' \| 'deny'`)<br>`payment_type` (`VARCHAR(50)`, NULL)<br>`snap_token` (`TEXT`, NULL)<br>`redirect_url` (`TEXT`, NULL)<br>`paid_at`, `expired_at` (`TIMESTAMPTZ(6)`, NULL)<br>`created_at`, `updated_at` (`TIMESTAMPTZ(6)`) | - **UNIQUE:** `midtrans_order_id`, `transaction_id`<br>- **FK (`fk_payments_invoice`):** `invoice_id → invoices(id)` (**`ON DELETE RESTRICT ON UPDATE NO ACTION`**)<br>- **CHECK:** `amount >= 0`; `status IN ('pending','settlement','capture','deny','cancel','expire','failure')`; `fraud_status IS NULL OR fraud_status IN ('accept','challenge','deny')`<br>- **INDEX:** `idx_payments_invoice_id`, `idx_payments_status`<br>- **RLS:** `ENABLE ROW LEVEL SECURITY` aktif (PR #96); **Relasi (1:N):** `webhook_events`.<br>- Menyimpan sesi pembayaran Snap per invoice (mendukung *reuse* sesi `pending` yang belum `expired_at` pada `UC-07`). |
| **14. `webhook_events`**<br>*(Log Audit & Idempotensi Webhook Midtrans — `PRO-56` / PR #96)* | `id` (`UUID`, PK, default `gen_random_uuid()`)<br>`event_key` (`VARCHAR(150)`, NOT NULL `UNIQUE`)<br>`provider` (`VARCHAR(30)`, NOT NULL, default `'midtrans'`)<br>`invoice_id` (`UUID`, NULL)<br>`payment_id` (`UUID`, NULL)<br>`midtrans_order_id` (`VARCHAR(60)`, NOT NULL)<br>`transaction_id` (`VARCHAR(100)`, NULL)<br>`transaction_status` (`VARCHAR(30)`, NOT NULL)<br>`fraud_status` (`VARCHAR(20)`, NULL)<br>`status_code` (`VARCHAR(10)`, NULL)<br>`gross_amount` (`VARCHAR(30)`, NOT NULL)<br>`payment_type` (`VARCHAR(50)`, NULL)<br>`signature_key` (`VARCHAR(150)`, NOT NULL)<br>`signature_valid` (`BOOLEAN`, NOT NULL, default `false`)<br>`processing_status` (`VARCHAR(30)`, NOT NULL, default `'received'` — `'received' \| 'processed' \| 'ignored_duplicate' \| 'rejected_signature' \| 'rejected_amount' \| 'failed'`)<br>`raw_payload` (`JSONB`, NOT NULL)<br>`error_message` (`TEXT`, NULL)<br>`processed_at` (`TIMESTAMPTZ(6)`, NULL)<br>`created_at` (`TIMESTAMPTZ(6)`) | - **UNIQUE:** `event_key`<br>- **PARTIAL UNIQUE INDEX (`uq_webhook_events_valid_tx_status`):** `(midtrans_order_id, transaction_status) WHERE signature_valid = true AND processing_status = 'processed'` — mencegah pemrosesan ganda hanya untuk webhook bersignature sah sehingga webhook palsu tidak pernah mengunci transaksi asli.<br>- **FK 1 (`fk_webhook_events_invoice`):** `invoice_id → invoices(id)` (`ON DELETE SET NULL ON UPDATE NO ACTION`)<br>- **FK 2 (`fk_webhook_events_payment`):** `payment_id → payments(id)` (`ON DELETE SET NULL ON UPDATE NO ACTION`)<br>- **CHECK:** `processing_status IN ('received','processed','ignored_duplicate','rejected_signature','rejected_amount','failed')`<br>- **INDEX:** `idx_webhook_events_invoice_id`, `idx_webhook_events_payment_id`, `idx_webhook_events_midtrans_order_id`, `idx_webhook_events_transaction_id`<br>- **RLS:** `ENABLE ROW LEVEL SECURITY` aktif (PR #96). |

### Skrip 5.1 — Migrasi DDL Target v4.2 (Delta dari Skema Aktual `develop` Pasca PR #96)

> **Catatan Baseline:** Tabel `partner_profiles` (`PRO-305`), `service_requests` (`PRO-302`), serta `payments` & `webhook_events` (`PRO-56` / PR #96, migrasi `20261125000000_add_payments_and_webhook_events_pro56`) **sudah ada di branch `develop`**. Skrip berikut adalah migrasi delta target v4.2 yang dirancang aman terhadap data seed eksisting (menggunakan pola 3 langkah: tambah kolom nullable → backfill → `SET NOT NULL` + constraint).

```sql
-- Migrasi delta target v4.2 dari skema aktual develop (Supabase PostgreSQL 17)

-- 1. Kolom unit dan stock pada products_services (sudah aktif di develop, tetap idempoten)
ALTER TABLE public.products_services
  ADD COLUMN IF NOT EXISTS unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0);

-- 1b. Tambahan kolom target nama_usaha pada partner_profiles (sinkron dengan stub partnerService.listVerified())
ALTER TABLE public.partner_profiles
  ADD COLUMN IF NOT EXISTS nama_usaha VARCHAR(150);

-- 2. Customer tanpa akun & isolasi per partner (migrasi 3 langkah aman terhadap data seed eksisting)
-- Langkah 2a: lepas constraint unik global & user_id, jadikan email opsional, tambah partner_id (NULLABLE terlebih dahulu)
ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_email_key,
  DROP CONSTRAINT IF EXISTS customers_phone_key,
  DROP COLUMN IF EXISTS user_id,
  ALTER COLUMN email DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS partner_id UUID;

-- Langkah 2b: backfill partner_id dari transaksi eksisting (atau partner seed default bila belum ada transaksi)
UPDATE public.customers c
SET partner_id = COALESCE(
  (SELECT q.partner_id FROM public.quotations q WHERE q.customer_id = c.id LIMIT 1),
  (SELECT i.partner_id FROM public.invoices i WHERE i.customer_id = c.id LIMIT 1),
  (SELECT o.partner_id FROM public.orders o WHERE o.customer_id = c.id LIMIT 1),
  (SELECT sr.partner_id FROM public.service_requests sr WHERE sr.customer_id = c.id LIMIT 1),
  (SELECT pp.partner_id FROM public.partner_profiles pp WHERE pp.is_verified = true ORDER BY pp.created_at ASC LIMIT 1)
)
WHERE c.partner_id IS NULL;

-- Langkah 2c: kunci NOT NULL, FK ke partner_profiles, index, dan UNIQUE (partner_id, phone)
ALTER TABLE public.customers
  ALTER COLUMN partner_id SET NOT NULL,
  ADD CONSTRAINT fk_customers_partner FOREIGN KEY (partner_id)
    REFERENCES public.partner_profiles(partner_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  ADD CONSTRAINT uq_customers_partner_phone UNIQUE (partner_id, phone);
CREATE INDEX IF NOT EXISTS idx_customers_partner_id ON public.customers (partner_id);

-- 3. Penyesuaian tabel eksisting service_requests dari develop (PRO-302) menuju target v4.2
-- Kondisi aktual develop: memiliki customer_phone, customer_email (NOT NULL), description, customer_user_id; belum ada request_number & product_service_id
ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS request_number VARCHAR(30),
  ADD COLUMN IF NOT EXISTS product_service_id UUID REFERENCES public.products_services(id) ON DELETE SET NULL,
  ALTER COLUMN customer_email DROP NOT NULL,
  DROP COLUMN IF EXISTS customer_user_id;

-- Backfill request_number untuk baris eksisting sebelum SET NOT NULL + UNIQUE
WITH numbered AS (
  SELECT id,
         'PMT-' || to_char(created_at, 'YYYYMM') || '-' || lpad(row_number() OVER (PARTITION BY to_char(created_at, 'YYYYMM') ORDER BY created_at, id)::text, 4, '0') AS gen_no
  FROM public.service_requests
  WHERE request_number IS NULL
)
UPDATE public.service_requests sr
SET request_number = n.gen_no
FROM numbered n
WHERE sr.id = n.id;

ALTER TABLE public.service_requests
  ALTER COLUMN request_number SET NOT NULL,
  ADD CONSTRAINT uq_service_requests_request_number UNIQUE (request_number);
CREATE INDEX IF NOT EXISTS idx_service_requests_product_service_id ON public.service_requests (product_service_id);

-- Penyeragaman status service_requests dari aktual develop ('baru'/'sudah_ditawarkan') ke target v4.2 ('NEW'/'QUOTED')
ALTER TABLE public.service_requests DROP CONSTRAINT IF EXISTS service_requests_status_check;
UPDATE public.service_requests SET status = CASE lower(status)
  WHEN 'baru' THEN 'NEW'
  WHEN 'sudah_ditawarkan' THEN 'QUOTED'
  ELSE upper(status)
END;
ALTER TABLE public.service_requests
  ALTER COLUMN status SET DEFAULT 'NEW',
  ADD CONSTRAINT ck_service_requests_status CHECK (status IN ('NEW', 'QUOTED'));

-- 4. Penyesuaian tabel quotations: penyeragaman status aktual develop ('draf'/'terkirim'/'disetujui') ke target v4.2 ('DRAFT'/'SENT'/'APPROVED')
ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS service_request_id UUID UNIQUE REFERENCES public.service_requests(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ(6);
ALTER TABLE public.quotations DROP CONSTRAINT IF EXISTS quotations_status_check;
UPDATE public.quotations SET status = CASE lower(status)
  WHEN 'draf' THEN 'DRAFT'
  WHEN 'terkirim' THEN 'SENT'
  WHEN 'disetujui' THEN 'APPROVED'
  ELSE upper(status)
END;
ALTER TABLE public.quotations
  ALTER COLUMN status SET DEFAULT 'DRAFT',
  ADD CONSTRAINT ck_quotations_status CHECK (status IN ('DRAFT', 'SENT', 'APPROVED'));

-- 5. Kode lacak 8 digit pada invoice (migrasi 3 langkah: tambah NULL -> backfill -> NOT NULL + UNIQUE + CHECK)
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tracking_code CHAR(8);
UPDATE public.invoices
  SET tracking_code = lpad((floor(random() * 100000000))::int::text, 8, '0')
  WHERE tracking_code IS NULL;  -- ulangi bila ada bentrok
ALTER TABLE public.invoices
  ALTER COLUMN tracking_code SET NOT NULL,
  ADD CONSTRAINT uq_invoices_tracking_code UNIQUE (tracking_code),
  ADD CONSTRAINT ck_invoices_tracking_code CHECK (tracking_code ~ '^[0-9]{8}$');

-- 6. Penyeragaman orders.status dari aktual develop ('baru'/'diproses'/'selesai') ke target v4.2 ('NEW'/'PROCESSING'/'COMPLETED')
-- Hapus constraint status lama terlebih dahulu agar UPDATE tidak ditolak
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
UPDATE public.orders SET status = CASE lower(status)
  WHEN 'baru' THEN 'NEW'
  WHEN 'diproses' THEN 'PROCESSING'
  WHEN 'selesai' THEN 'COMPLETED'
  ELSE upper(status)
END;
ALTER TABLE public.orders
  ALTER COLUMN status SET DEFAULT 'NEW',
  ADD CONSTRAINT ck_orders_status CHECK (status IN ('NEW', 'PROCESSING', 'COMPLETED'));
```

---

# 6. Spesifikasi Kontrak API & Integrasi Antarmodul

## 6.1 Konvensi Alamat Endpoint, Autentikasi Hibrida & Amplop Seragam

Seluruh endpoint Modul 4 menggunakan awalan `/api/m4/v1/{resource}` dan mengembalikan respons dalam **Unified JSON Envelope** (`{ success, data, meta, error }`). Sesuai penyelarasan BRD dan Panduan API Bersama v1.0, skema autentikasi dibagi menjadi tiga kategori:

1. **Endpoint Back-Office Partner & Administrator:** Wajib menyertakan `Authorization: Bearer <JWT M1>` dengan izin `m4.*` (`BR-03`).
2. **Endpoint Lintas Modul dari M5:** `POST /api/m4/v1/checkouts` (Kontrak `K-04`, checkout produk), `POST /api/m4/v1/service-requests` (Kontrak `K-06`, form permintaan jasa), serta `GET /api/m4/v1/track/[kode]` dan `POST /api/m4/v1/track/[kode]/payments` (Kontrak `K-07`, halaman Lacak pesanan). Semuanya dipanggil M5 dengan `X-Service-Key` tanpa JWT customer (`BR-10`).
3. **Webhook Pembayaran:** Callback Midtrans `POST /api/m4/v1/webhooks/payments/midtrans` diverifikasi SHA-512 dan, bila pembayaran berhasil, mengubah invoice menjadi `PAID` sekaligus membuat order baru. Endpoint `/me/...` untuk customer berakun dihapus.

## 6.2 Katalog Lengkap Endpoint REST API Modul 4

| Method & Path Endpoint | Aktor / Mekanisme Auth | Terkait BRQ / UC | Deskripsi Fungsional & Aturan Validasi |
| :--- | :--- | :--- | :--- |
| `GET /api/m4/v1/products`<br>`POST /api/m4/v1/products` | Bearer JWT (Partner/Admin) atau Publik Katalog M5 | `BRQ-01`, `BRQ-03` / `UC-01` / `K-05` | Mengambil katalog aktif (Partner: filter `partner_id` JWT; Admin: lintas partner dengan filter opsional `partner_id`) atau menambah item baru sesuai `tipe_usaha` partner (`BR-02`). Role Partner mengambil `partner_id` dari JWT (payload diabaikan); Role Admin wajib mengirim `partner_id` tervalidasi M3 (kosong/tidak ditemukan dibalas `422`). SKU dibuat otomatis oleh sistem (`PRD-...` untuk `PRODUCT` maupun `SRV-...` untuk `SERVICE`) bila tidak dikirim (`TB-06`), tanpa input SKU manual di formulir. |
| `GET /api/m4/v1/products/[id]`<br>`PUT /api/m4/v1/products/[id]`<br>`DELETE /api/m4/v1/products/[id]` | Bearer JWT (Partner, Admin) | `BRQ-01` / `UC-01` | Mengambil detail, memperbarui data, atau menonaktifkan produk/jasa (`BR-03`, `BR-05`). Pada `PUT`, `partner_id` pemilik tidak dapat diganti. |
| `GET /api/m4/v1/customers`<br>`POST /api/m4/v1/customers`<br>`PUT` & `DELETE /customers/[id]` | Bearer JWT (Partner, Admin) | `BRQ-02`, `BRQ-03` / `UC-02` | Mengelola data pelanggan (`name`, `phone` WhatsApp, `email` & `address` opsional) terisolasi per `partner_id` dengan validasi kolom wajib dan `UNIQUE (partner_id, phone)` (`BR-03`, `BR-04`). Role Partner: `partner_id` dari JWT (payload diabaikan). Role Admin: daftar mendukung filter `partner_id`; saat `POST`, `partner_id` wajib di payload dan tervalidasi M3 (kosong/tidak ditemukan dibalas `422`); pada `PUT`, `partner_id` dikunci dan diabaikan di payload. |
| `POST /api/m4/v1/service-requests` | Modul 5 (`X-Service-Key`) | `BRQ-04` / `UC-03` / Kontrak `K-06` (`M5-US2`) | **[Ubah]** Menerima form permintaan jasa dari M5. **Aktual `develop` (`PRO-302`):** menerima `partner_id`, `customer_name`, `customer_email`, `customer_phone`, `title`, `description` (opsional `customer_user_id`), mengembalikan `id` & `status: "baru"`. **Target migrasi kontrak `K-06` (v4.2):** tanpa login customer (`customer_email` opsional, hapus `customer_user_id`), mendukung `product_service_id`, alias `phone`/`customer_phone` dan `message`/`description`, upsert `customers` berdasarkan `(partner_id, phone)` (`U-03`), lalu menyimpan `service_requests` dengan nomor `request_number` (`PMT-...`). Ditolak `422`/`403` bila partner bertipe produk (`BR-13`). |
| `GET /api/m4/v1/service-requests`<br>`GET /api/m4/v1/service-requests/[id]` | Bearer JWT (Partner jasa) | `BRQ-04` / `UC-03` | Daftar dan detail permintaan milik partner (filter `partner_id`, `BR-14`). Detail menyertakan `quotation_id` bila sudah ditawarkan, sehingga tombol Buat penawaran tidak tampil lagi. |
| `GET /api/m4/v1/quotations`<br>`GET /api/m4/v1/quotations/[id]`<br>`POST /api/m4/v1/quotations` | Bearer JWT (Partner jasa) | `BRQ-05` / `UC-04` | `POST` wajib `service_request_id`; data customer terisi dari permintaan, item hanya `SERVICE`, status awal `draf`/`DRAFT`. Dalam transaksi yang sama status permintaan diubah ke `sudah_ditawarkan`/`QUOTED` (`BR-06`, `BR-13`, `BR-14`). |
| `PUT /api/m4/v1/quotations/[id]` | Bearer JWT (Partner jasa) | `BRQ-05` / `UC-04` | **[Baru]** Merevisi item, harga, atau catatan penawaran selama belum disetujui (nomor `PNW-` tetap, `updated_at` diperbarui). Edit saat draf tetap draf; edit saat terkirim mengembalikan status ke draf dan mengosongkan `sent_at` sehingga Partner wajib unduh PDF & kirim WA ulang. Status disetujui ditolak `422 QUOTATION_LOCKED` (`BR-06`). |
| `GET /api/m4/v1/quotations/[id]/pdf` | Bearer JWT (Partner jasa) | `BRQ-05` / `UC-04` | **[Baru]** Mengonversi detail penawaran (nomor, data customer, item jasa, total, masa berlaku) menjadi file PDF (`application/pdf`) untuk diunduh partner. |
| `POST /api/m4/v1/quotations/[id]/send-whatsapp` | Bearer JWT (Partner jasa) | `BRQ-05` / `UC-04` | *(Rute kanonik aktif di BE & FE `develop`)* Mengubah status `draf`/`DRAFT` → `terkirim`/`SENT`, mengisi `sent_at`, dan mengembalikan `wa_url` (`https://wa.me/62...?text=...`) berisi nomor penawaran dan total. File PDF dilampirkan partner secara manual di chat WhatsApp. |
| `POST /api/m4/v1/quotations/[id]/approve` | Bearer JWT (Partner jasa) | `BRQ-06` / `UC-05` | **[Baru, menggantikan `/me/quotations/[id]/approve`]** Partner menandai penawaran Disetujui setelah customer menyatakan setuju lewat WhatsApp. Hanya dari `terkirim`/`SENT` → `disetujui`/`APPROVED` dan mengisi `approved_at`; status lain ditolak `422 QUOTATION_NOT_SENT` (`BR-06`). |
| `POST /api/m4/v1/quotations/[id]/convert` | Bearer JWT (Partner jasa) | `BRQ-07` / `UC-06` | **[Ubah]** Mengonversi penawaran Disetujui menjadi invoice Belum lunas (`UNPAID`) dengan `tracking_code` 8 digit acak; order belum dibuat (`BR-07`). Menolak dengan `422 QUOTATION_NOT_APPROVED` jika status bukan disetujui. |
| `GET /api/m4/v1/invoices` | Bearer JWT (Partner) | `BRQ-07` / `UC-06` | **[Baru]** Daftar invoice milik partner (`WHERE partner_id`), mendukung filter status (`belum_lunas` / `lunas`) dan pencarian nomor atau customer. Mengembalikan nomor invoice, `tracking_code`, customer, nomor order (`null` bila belum lunas), jatuh tempo, total, dan status. Role Admin ditolak `403` (`BR-03`). |
| `GET /api/m4/v1/invoices/[id]` | Bearer JWT (Partner) | `BRQ-07` / `UC-06` | **[Baru]** Detail invoice milik partner: `tracking_code`, customer (nama, WhatsApp), item, total, sumber (penawaran atau checkout M5), tanggal bayar, dan order terkait. Role Admin ditolak `403` (`BR-03`). |
| `POST /api/m4/v1/invoices/[id]/send` | Bearer JWT (Partner) | `BRQ-07` / `UC-06` | **[Baru]** Mengembalikan `wa_url` berisi nomor invoice, total tagihan, kode lacak 8 digit, dan tautan halaman Lacak dari env `M5_TRACK_URL` (`?kode=XXXXXXXX`, atau fallback teks petunjuk bila belum diset) untuk dikirim ke WhatsApp customer. Role Admin ditolak `403` (`BR-03`). |
| `POST /api/m4/v1/checkouts` | Modul 5 (`X-Service-Key`) | `BRQ-13` / Kontrak `K-04` (`M5-US4`) | **[Ubah, menggantikan `POST /orders`]** Checkout produk dari M5 tanpa login customer (nama, nomor WhatsApp, alamat wajib, `BR-11`). Memvalidasi jumlah item terhadap stok produk saat ini (ditolak `422 STOCK_INSUFFICIENT` bila melebihi stok; validasi saja, tidak mengurangi stok otomatis). Upsert `customers` berdasarkan `(partner_id, phone)`, lalu menerbitkan invoice (`belum_lunas`) beserta nomor `INV-` dan `tracking_code`; order dibuat setelah lunas. |
| `GET /api/m4/v1/track/[kode]` | Modul 5 (`X-Service-Key`), publik terbatas | `BRQ-12` / `UC-09` / Kontrak `K-07` | **[Baru, menggantikan `/me/orders`]** Mencari invoice berdasarkan `tracking_code` dan mengembalikan hanya data non-PII: nomor invoice, nama partner, total, status invoice, serta status order dan `status_updated_at` bila order sudah ada (dilarang mengekspos `customer_name`, `phone`, `email`, atau alamat). Kode tidak dikenal dibalas `404 TRACKING_CODE_NOT_FOUND`; dibatasi *rate limit* (`429 TOO_MANY_REQUESTS`, kunci berbasis `X-Forwarded-For` / `tracking_code` di balik `X-Service-Key` M5, `NFR-02`). |
| `POST /api/m4/v1/track/[kode]/payments` | Modul 5 (`X-Service-Key`), publik terbatas | `BRQ-08` / `UC-07` | **[Baru, menggantikan `/me/invoices` dan `/invoices/[id]/payments`]** Membuat atau menggunakan ulang (*reuse*) sesi pembayaran Midtrans Snap pada tabel `payments` (`snap_token`, `redirect_url`) selama masih `pending` dan belum melewati `expired_at` untuk invoice `UNPAID` dengan `tracking_code` tersebut. Menolak invoice yang sudah lunas dengan `422 INVOICE_ALREADY_PAID` dan kode tak dikenal dengan `404 TRACKING_CODE_NOT_FOUND` (turut dibatasi *rate limit* `429 TOO_MANY_REQUESTS`). |
| `POST /api/m4/v1/webhooks/payments/midtrans` | Publik (Verifikasi SHA-512) | `BRQ-08`, `BRQ-09` / `UC-07` | **[Ubah]** Memverifikasi `signature_key` SHA-512 (`NFR-03`). Jika `settlement`/`capture`: invoice menjadi `PAID` dan order baru dibuat dalam satu transaksi (`BR-08`). Jika gagal: tetap `UNPAID`, order tidak dibuat. |
| `GET /api/m4/v1/orders`<br>`GET /api/m4/v1/orders/[id]`<br>`PATCH /api/m4/v1/orders/[id]/status` | Bearer JWT (Partner) | `BRQ-10`, `BRQ-11` / `UC-08` | Daftar order milik partner (hanya dari invoice Lunas), detail order (`GET /orders/[id]`: item, customer, invoice Lunas & tanggal bayar, status order, `status_updated_at`), serta pembaruan progres (`baru` → `diproses` → `selesai` di API; `NEW` → `PROCESSING` → `COMPLETED` di DB) dengan pencatatan `status_updated_at`. Menolak perubahan jika order sudah `COMPLETED` (`BR-09`); Role Admin ditolak `403` (`BR-03`). |
| `GET /api/m4/v1/dashboard-summary` | Bearer JWT / `X-Service-Key` | `BRQ-14` / Kontrak `K-03` | Menyuplai ringkasan penjualan ke Dashboard Modul 2 (`M2-US2`). |

## 6.3 Contoh Payload Kontrak Permintaan Jasa (K-06), Persetujuan Penawaran, Invoice & Lacak Pesanan

### Contoh 6.1 — Kontrak Permintaan Jasa dari M5 (K-06), Persetujuan Penawaran oleh Partner, Invoice Berkode Lacak, dan Lacak Pesanan (K-07)

```jsonc
// 1a. Kontrak Aktual di develop (PRO-302): Form Permintaan Jasa dari M5
// POST /api/m4/v1/service-requests   (X-Service-Key)
{
  "partner_id": "00000000-0000-0000-0000-000000000001",
  "customer_name": "Rina Puspita",
  "customer_email": "rina.puspita@contoh.id",
  "customer_phone": "081234567890",
  "title": "Pendampingan laporan keuangan Q4",
  "description": "Untuk 3 cabang, target selesai akhir Desember"
}

// Response 201 Created (aktual develop)
{
  "success": true,
  "data": {
    "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "status": "baru"
  }
}

// 1b. Target Migrasi Kontrak K-06 (v4.2, setelah Skrip 5.1 langkah 3):
// Menambah product_service_id, email opsional, alias phone/customer_phone & message/description, serta request_number
{
  "partner_id": "00000000-0000-0000-0000-000000000001",
  "product_service_id": "a0000000-0000-4000-8000-000000000010",
  "customer_name": "Rina Puspita",
  "customer_phone": "081234567890",          // alias target K-06: "phone"
  "title": "Pendampingan laporan keuangan Q4",
  "description": "Untuk 3 cabang, target selesai akhir Desember" // alias target K-06: "message"
}

// Response 201 Created (target migrasi K-06 v4.2)
{
  "success": true,
  "data": {
    "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "request_number": "PMT-202611-0007",
    "status": "baru"
  }
}

// 2. UC-04 & UC-05: Partner kirim penawaran via WhatsApp & mencatat persetujuan customer
// Kirim WA: POST /api/m4/v1/quotations/{id}/send-whatsapp   (Bearer JWT partner jasa) -> status "terkirim" + wa_url
// Setujui : POST /api/m4/v1/quotations/{id}/approve         (Bearer JWT partner jasa)
{
  "success": true,
  "data": {
    "quotation_number": "PNW-202611-0006",
    "status": "disetujui",
    "approved_at": "2026-11-17T13:40:00+07:00"
  }
}
// Status selain "terkirim" -> 422 { "success": false, "error": { "code": "QUOTATION_NOT_SENT" } }

// 3. UC-06: Invoice dibuat dengan kode lacak (order belum ada)
// POST /api/m4/v1/quotations/{id}/convert   (Bearer JWT partner)
{
  "success": true,
  "data": {
    "invoice_number": "INV-202611-0003",
    "tracking_code": "48293615",
    "invoice_status": "belum_lunas",
    "order": null
  }
}

// 4. UC-09 & UC-07: Customer melacak & membayar pesanan dari halaman Lacak M5 (bebas PII)
// GET /api/m4/v1/track/48293615   (X-Service-Key dari M5; rate limit via X-Forwarded-For / tracking_code)
{
  "success": true,
  "data": {
    "invoice_number": "INV-202611-0003",
    "partner_name": "Studio Kreasi Mandiri",
    "total_amount": "4500000.00",
    "invoice_status": "lunas",
    "order_number": "ORD-202611-0003",
    "order_status": "diproses",
    "status_updated_at": "2026-11-18T09:30:00+07:00"
  }
}
// Sebelum lunas: "invoice_status": "belum_lunas", "order_status": null (tampil "Menunggu pembayaran")
// Kode tidak dikenal -> 404 { "success": false, "error": { "code": "TRACKING_CODE_NOT_FOUND" } }
// Melebihi batas percobaan -> 429 { "success": false, "error": { "code": "TOO_MANY_REQUESTS" } }
// POST /api/m4/v1/track/48293615/payments -> reuse sesi payments pending yg belum expired; bila sudah lunas -> 422 { "success": false, "error": { "code": "INVOICE_ALREADY_PAID" } }
```

---

# 7. Standar UI/UX, Kebutuhan Non-Fungsional, Risiko & Keputusan

## 7.1 Ketentuan Antarmuka Pengguna (Panduan UI Bersama v1.0 & BRD TB-06)

| Dimensi Desain UI | Spesifikasi Teknis Wajib pada Modul 4 |
| :--- | :--- |
| **Tata Letak & Navigasi** | Navbar atas tetap (*sticky*), Sidebar kiri (`240px`, *sticky*), grup menu **"Penjualan"** untuk **Partner Jasa**: Jasa, Pelanggan, Permintaan, Penawaran, Invoice, Order; **Partner Produk**: Produk, Pelanggan, Invoice, Order; **Administrator Penjualan**: **Katalog** dan **Pelanggan** saja (lintas partner). Label peran Admin di UI adalah **"Administrator Penjualan"** (profil & dropdown akun) dan boleh disingkat **"Admin Penjualan"** pada badge navbar (bukan "Super Admin"). Akses langsung Admin ke `/permintaan`, `/penawaran`, `/invoice`, `/invoice/lihat/[id]`, `/order`, dan `/order/lihat/[id]` (terlindungi via `RouteAccessGuard` di `layout.tsx`) di-redirect ke halaman Katalog dengan pesan *"Anda tidak memiliki akses ke halaman ini"*. Customer tidak memakai portal; halaman Lacak pesanan berada di M5. |
| **Tampilan Adaptif Tipe Usaha Partner & Mode Admin (`TB-06`, `BR-02`, `BR-03`)** | - **Mode Partner Produk:** Tabel dan detail menampilkan SKU (dibuat otomatis oleh sistem, *read-only*), Nama Produk, Stok, Satuan, Harga, dan Deskripsi; formulir tambah/ubah tidak menampilkan input SKU manual.<br>- **Mode Partner Jasa:** Tabel, detail, PDF, dan form wajib menyembunyikan kolom `Stok`, `SKU`, dan `Berat` (hanya menampilkan Nama Jasa, Satuan Layanan, Harga, dan Deskripsi).<br>- **Mode Administrator Penjualan:** Daftar Katalog dan Pelanggan menampilkan **kolom Partner** serta **filter per partner**. Form tambah Katalog dan Pelanggan wajib menampilkan dropdown **"Partner pemilik"** (partner terverifikasi M3 via satu pintu `partnerService.listVerified()`) di urutan pertama; pada Katalog, tipe item (Produk/Jasa) terisi otomatis dari `tipe_usaha` partner (tidak bisa diubah), tanpa input SKU manual, dan field menyesuaikan tipe (Jasa menyembunyikan SKU, stok, berat). Pada mode ubah **Katalog maupun Pelanggan**, dropdown Partner pemilik tampil nonaktif dan tidak bisa diganti. Sesuai desain Figma, tidak ada tombol/modal Impor CSV pada halaman Katalog.<br>- **Jatuh Tempo Invoice:** Default 7 hari kalender sejak terbit; bila lewat jatuh tempo, kolom Jatuh Tempo di daftar dan detail invoice menampilkan teks merah `"Lewat jatuh tempo"` sementara badge status tetap kuning `"Belum lunas"`.<br>- **Penghapusan PPN & Istilah Lama:** Input/kolom PPN dan baris "Pajak" disembunyikan di seluruh halaman (Katalog, Penawaran, Invoice, Order, PDF penawaran). Teks `"PPN 11%"`, `"buku besar 4-4000"`, dan `"Pengaturan Finansial"` dihapus dari UI. |
| **Lima Warna Status Baku** | - **Abu-abu:** Nonaktif, Draf (Penawaran), Sudah ditawarkan (Permintaan)<br>- **Kuning:** Terkirim (Penawaran), Belum lunas (Invoice), Baru (Order)<br>- **Biru Muda:** Baru (Permintaan), Diproses (Order)<br>- **Hijau:** Disetujui (Penawaran), Lunas (Invoice), Selesai (Order), Aktif<br>- **Merah:** Gagal |
| **Format Data & Ikonografi** | Mata uang `Rp 1.250.000` (rata kanan); tanggal `7 Nov 2026, 17.01 WIB`; telepon `+62 812 3456 7890` (format tunggal `+62` terkunci). Menggunakan ikon Lucide React (dilarang keras memakai ikon keyboard fisik dan ikon bintang Gemini). |

## 7.2 Kebutuhan Non-Fungsional (NFR-01 s/d NFR-05) & Standar Kualitas

| Kode NFR | Aspek Non-Fungsional | Spesifikasi Teknis & Mekanisme Penegakan (Mengacu BRD) |
| :--- | :--- | :--- |
| `NFR-01` | Isolasi Data Antar-Partner & Kontrol Akses (`BR-03`) | Setiap Partner yang login via JWT M1 hanya dapat melihat dan memodifikasi katalog, pelanggan, permintaan, penawaran, invoice, dan order milik `partner_id`-nya. Administrator Penjualan memiliki akses lintas partner hanya untuk katalog produk/jasa dan data pelanggan; endpoint transaksi menolak role Admin (`403`). |
| `NFR-02` | Proteksi Data Pesanan Customer (`BRQ-12`, `BR-10`) | Data pesanan hanya dapat dibuka dengan kode lacak 8 digit acak; respons `GET /track/[kode]` hanya memuat nomor invoice, nama partner, total, status, dan waktu tanpa PII (`customer_name`, `phone`, `email`, alamat). Kode salah dibalas `404 TRACKING_CODE_NOT_FOUND`, dan percobaan dibatasi *rate limit* (`429 TOO_MANY_REQUESTS`, kunci berbasis `X-Forwarded-For` / `tracking_code` di balik `X-Service-Key` M5) untuk mencegah tebak-tebakan kode. Pada `POST /track/[kode]/payments`, invoice lunas ditolak `422 INVOICE_ALREADY_PAID` dan sesi `payments` `pending` yang belum kedaluwarsa digunakan ulang. |
| `NFR-03` | Keamanan & Integritas Notifikasi Webhook Midtrans (`BR-08`) | Setiap request ke `/api/m4/v1/webhooks/payments/midtrans` wajib diverifikasi dengan rumus `SHA512(order_id + status_code + gross_amount + SERVER_KEY)` dan pencocokan `gross_amount == total_amount`. Notifikasi palsu ditolak (HTTP `401`). |
| `NFR-04` | Integritas Finansial & Transaksi Atomik | Semua nilai uang menggunakan `DECIMAL(15,2)` dengan pembulatan *Round-Half-Up* per baris. Pembuatan dokumen multi-tabel wajib berada di dalam transaksi atomik `prisma.$transaction`. |
| `NFR-05` | Kualitas Kode & Batas Ukuran Berkas (Ponytail) | Wajib menggunakan *Strict TypeScript* (tanpa `any`), `0` error ESLint, dan setiap berkas kode wajib berukuran `< 400` baris (ideal `< 300` baris). |

## 7.3 Matriks Risiko, Mitigasi & Keputusan Rancangan (U-01 s/d U-05)

| Kode / Risiko | Deskripsi Risiko / Usulan Keputusan (BRD) | Mitigasi & Ketetapan Rancangan Teknis di PRD |
| :--- | :--- | :--- |
| **Risiko M3** | Kontrak data partner (`tipe_usaha`) dari M3 belum siap di Sprint 1. | Menggunakan stub `partner_profiles` lokal hanya-baca di M4 (kolom minimal: `partner_id`, `nama_usaha`, `tipe_usaha`, status verifikasi) melalui satu pintu `partnerService.listVerified()` dengan `partner_id` cocok terhadap token JWT dummy partner; saat API M3 siap cukup isi fungsi tersebut yang diganti. |
| **Risiko Webhook** | Webhook Midtrans tidak dapat menjangkau server lokal saat demo. | Menyediakan deploy di Vercel ber-URL publik serta endpoint simulasi/pengujian otomatis di test suite. |
| **Risiko Kode Lacak** | Kode lacak diketahui orang lain atau ditebak. | Kode 8 digit acak (bukan berurutan), *rate limit* per IP pada `/track`, dan respons hanya memuat status serta waktu tanpa data pribadi. |
| **Usulan `U-01`** | Order Baru terbentuk otomatis setelah invoice Lunas, sehingga partner hanya memproses pesanan yang sudah dibayar. | Diterapkan pada webhook Midtrans: invoice `PAID` dan `orders` (`NEW` di DB / `baru` di API) dibuat dalam satu `prisma.$transaction`; tidak ada endpoint lain yang membuat order. |
| **Usulan `U-02`** | Satu checkout hanya untuk satu partner; keranjang lintas partner dipecah per partner. | Payload `POST /api/m4/v1/checkouts` menerima satu `partner_id` per invoice. |
| **Usulan `U-03`** | Customer otomatis tercatat sebagai pelanggan milik masing-masing partner saat mengirim permintaan atau checkout, dicocokkan dari pasangan `(partner_id, phone)`. | Service permintaan dan checkout melakukan *upsert* ke tabel `customers` berdasarkan `(partner_id, phone)` sebelum membuat `service_requests` atau `invoices`, dengan `UNIQUE (partner_id, phone)` tanpa tabel `partner_customers`. |
| **Usulan `U-04`** | Customer tidak memakai akun; pembayaran dan pelacakan memakai kode lacak 8 digit pada invoice. | Endpoint `GET /api/m4/v1/track/[kode]` dan `POST /track/[kode]/payments` dipanggil halaman Lacak pesanan M5 (`K-07`); kolom `invoices.tracking_code UNIQUE`. |
| **Usulan `U-05`** | Persetujuan penawaran disampaikan customer lewat WhatsApp dan dicatat partner di sistem (`M4-US2 AC-3`). | Diterapkan lewat `POST /api/m4/v1/quotations/[id]/approve` oleh partner; menunggu persetujuan PO. |
