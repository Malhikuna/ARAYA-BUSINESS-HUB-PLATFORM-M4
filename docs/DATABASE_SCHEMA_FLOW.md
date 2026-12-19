# Dokumentasi & Alur Skema Database (Modul 4)

Dokumen ini menjelaskan struktur, relasi antar-tabel, dan alur pergerakan data pada skema basis data PostgreSQL/Prisma ([`prisma/schema.prisma`](../prisma/schema.prisma)) yang terdiri dari **14 tabel**.

---

## 1. Diagram Relasi Antar-Tabel (ERD)

```mermaid
erDiagram
    partner_profiles ||--o{ products_services : "partner_id"
    partner_profiles ||--o{ service_requests : "partner_id"
    partner_profiles ||--o{ quotations : "partner_id"
    partner_profiles ||--o{ orders : "partner_id"
    partner_profiles ||--o{ invoices : "partner_id"

    tax_rates ||--o{ products_services : "tax_rate_id"

    customers ||--o{ service_requests : "customer_id"
    customers ||--o{ quotations : "customer_id"
    customers ||--o{ orders : "customer_id"
    customers ||--o{ invoices : "customer_id"

    service_requests ||--o| quotations : "service_request_id (1:1)"

    quotations ||--|{ quotation_items : "quotation_id"
    quotations ||--o| invoices : "quotation_id (1:1)"

    orders ||--|{ order_items : "order_id"
    orders ||--o| invoices : "order_id (1:1)"

    invoices ||--|{ invoice_items : "invoice_id"
    invoices ||--o{ payments : "invoice_id"
    invoices ||--o{ webhook_events : "invoice_id"

    payments ||--o{ webhook_events : "payment_id"

    products_services ||--o{ quotation_items : "product_service_id"
    products_services ||--o{ order_items : "product_service_id"
    products_services ||--o{ invoice_items : "product_service_id"
```

---

## 2. Pengelompokan 14 Tabel dalam Skema

Seluruh tabel pada skema basis data dibagi ke dalam 4 kelompok fungsional:

| Kelompok | Nama Tabel | Fungsi Utama dalam Skema |
| :--- | :--- | :--- |
| **1. Master & Referensi** | `partner_profiles` | Menyimpan identitas mitra (`partner_id`, `user_id`), kategori usaha (`tipe_usaha`: `'produk'` \| `'jasa'`), dan status verifikasi (`is_verified`). |
| | `tax_rates` | Menyimpan daftar tarif pajak (`name`, `rate` `Decimal(5,2)`, `is_active`). |
| | `products_services` | Menyimpan katalog produk dan jasa milik partner (`sku` unik, `type`, `unit`, `stock`, `price`, `tax_rate_id`, `partner_id`). |
| | `customers` | Menyimpan profil pelanggan (`name`, `email` unik, `phone` unik, `address`) serta `user_id` (opsional/nullable) untuk mengikat data ke akun login pelanggan. |
| **2. Alur Jasa & Penawaran** | `service_requests` | Menyimpan permintaan jasa yang masuk untuk partner tertentu (`partner_id`, `customer_id`, `customer_user_id`, identitas kontak customer, `title`, `description`, dan `status`: `'baru'` \| `'sudah_ditawarkan'`). |
| | `quotations` | Menyimpan kepala dokumen penawaran harga (`quotation_number` unik, `service_request_id` unik opsional, `customer_id`, `partner_id`, `status`: `'draf'` \| `'terkirim'` \| `'disetujui'`, waktu `sent_at`, `approved_at`, serta rekap nilai uang). |
| | `quotation_items` | Menyimpan rincian baris item di dalam sebuah `quotations` (`quotation_id`, `product_service_id`, `quantity`, `unit_price`, `discount_amount`, `tax_rate`, `tax_amount`, `subtotal`, `total_amount`). |
| **3. Alur Pesanan Produk** | `orders` | Menyimpan kepala dokumen pesanan pembelian (`order_number` unik, `customer_id`, `partner_id`, `status`: `'baru'` \| `'diproses'` \| `'selesai'` \| `'dibatalkan'`, `status_updated_at`, serta rekap nilai uang). |
| | `order_items` | Menyimpan rincian baris item di dalam sebuah `orders` (`order_id`, `product_service_id`, `quantity`, `unit_price`, `discount_amount`, `tax_rate`, `tax_amount`, `subtotal`, `total_amount`). |
| **4. Penagihan, Pembayaran, Webhook & Penomoran** | `invoices` | Menyimpan kepala dokumen tagihan/faktur (`invoice_number` unik) yang berasal dari `quotation_id` (unik opsional) **atau** `order_id` (unik opsional), beserta status bayar (`status`: `'UNPAID'` \| `'PAID'` \| `'belum_lunas'` \| `'lunas'`, `paid_at`, `payment_method`, `snap_token`). |
| | `invoice_items` | Menyimpan rincian baris item di dalam sebuah `invoices` (`invoice_id`, `product_service_id`, `quantity`, `unit_price`, `discount_amount`, `tax_rate`, `tax_amount`, `subtotal`, `total_amount`). |
| | `payments` | Menyimpan sesi dan riwayat transaksi pembayaran Midtrans Snap per invoice (`invoice_id`, `midtrans_order_id` unik, `transaction_id` unik opsional, `amount`, `status`: `'pending'` \| `'settlement'` \| `'capture'` \| `'deny'` \| `'cancel'` \| `'expire'` \| `'failure'`, `fraud_status`, `payment_type`, `snap_token`, `redirect_url`, `paid_at`, `expired_at`). |
| | `webhook_events` | Menyimpan log audit dan idempotensi notifikasi webhook Midtrans (`event_key` unik, `invoice_id`, `payment_id`, `midtrans_order_id`, `transaction_id`, `transaction_status`, `fraud_status`, `status_code`, `gross_amount`, `signature_key`, `signature_valid`, `processing_status`, `raw_payload`, `error_message`, `processed_at`). |
| | `document_sequences` | Menyimpan penghitung nomor urut dokumen bulanan (`document_type`: `'QUOTATION'` \| `'INVOICE'` \| `'ORDER'`, `period` format `YYYYMM`, dan `last_number`). |

---

## 3. Penjelasan Alur Data pada Skema Database

Di dalam skema ini, seluruh transaksi bermuara ke tabel **`invoices`** dan **`invoice_items`** dari **2 jalur masuk** (**Jalur A: Permintaan Jasa & Penawaran** dan **Jalur B: Pesanan Produk Langsung**), kemudian diselesaikan melalui siklus sesi pembayaran **`payments`** dan verifikasi callback **`webhook_events`**.

```mermaid
flowchart TD
    subgraph MASTER["1. Tabel Master"]
        PP["partner_profiles"]
        TR["tax_rates"]
        PS["products_services"]
        CU["customers"]
        PP --> PS
        TR --> PS
    end

    subgraph JALUR_A["2A. Jalur Jasa & Penawaran"]
        SR["service_requests<br/>(status: baru -> sudah_ditawarkan)"]
        QUO["quotations<br/>(status: draf -> terkirim -> disetujui)"]
        QI["quotation_items"]
        SR -->|"service_request_id (UNIQUE)"| QUO
        QUO --> QI
    end

    subgraph JALUR_B["2B. Jalur Pesanan Produk"]
        ORD["orders<br/>(status: baru -> diproses -> selesai / dibatalkan)"]
        OI["order_items"]
        ORD --> OI
    end

    subgraph TAGIHAN["3. Muara Penagihan, Pembayaran & Webhook"]
        INV["invoices<br/>(status: UNPAID/belum_lunas -> PAID/lunas)"]
        II["invoice_items"]
        PAY["payments<br/>(status: pending -> settlement/capture | deny/cancel/expire/failure)"]
        WH["webhook_events<br/>(processing_status: received -> processed | ignored_duplicate | rejected_*)"]
        INV --> II
        INV -->|"invoice_id (1:N)"| PAY
        INV -->|"invoice_id"| WH
        PAY -->|"payment_id"| WH
    end

    CU --> SR
    CU --> QUO
    CU --> ORD
    CU --> INV
    PS --> QI
    PS --> OI
    PS --> II
    QUO -->|"quotation_id (UNIQUE)"| INV
    ORD -->|"order_id (UNIQUE)"| INV
```

---

### Tahap 1: Inisialisasi Data Master (`partner_profiles`, `tax_rates`, `products_services`, `customers`)

1. **`partner_profiles` sebagai Akar Kepemilikan Mitra:**
   - Setiap mitra memiliki satu baris di `partner_profiles` dengan Primary Key `partner_id` dan `user_id` (`UNIQUE`).
   - Kolom `tipe_usaha` menentukan apakah mitra bergerak di bidang `'produk'` atau `'jasa'`, sedangkan `is_verified` menentukan apakah mitra sudah terverifikasi.
   - Hampir seluruh tabel operasional (`products_services`, `service_requests`, `quotations`, `orders`, `invoices`) memiliki Foreign Key `partner_id` yang mengarah ke `partner_profiles.partner_id` dengan aturan `ON DELETE RESTRICT` (profil partner tidak bisa dihapus jika sudah memiliki katalog atau transaksi).
2. **`tax_rates` dan `products_services`:**
   - Tabel `tax_rates` menyimpan persentase pajak (misalnya `rate = 11.00`).
   - Saat partner menambahkan produk atau jasa ke `products_services`, baris tersebut wajib mengisi `partner_id` (pemilik katalog) dan dapat menunjuk `tax_rate_id` ke `tax_rates.id`.
3. **`customers`:**
   - Menyimpan data pelanggan dengan `email` dan `phone` yang bersifat `UNIQUE`.
   - Kolom `user_id` (berindeks `idx_customers_user_id`) menghubungkan data pelanggan dengan ID akun pengguna yang sedang login, sehingga sistem dapat memfilter penawaran atau tagihan khusus milik akun pelanggan tersebut.

---

### Tahap 2A: Alur Permintaan Jasa hingga Penawaran (`service_requests` ➔ `quotations` ➔ `quotation_items`)

Alur ini digunakan ketika transaksi diawali dari permintaan jasa atau pembuatan surat penawaran harga:

1. **Pencatatan Permintaan Jasa (`service_requests`):**
   - Ketika pelanggan mengajukan permintaan jasa ke seorang partner, data disimpan ke `service_requests` dengan `partner_id` (wajib), `customer_id` (opsional, menunjuk ke `customers.id`), dan `customer_user_id` (berindeks untuk pencarian riwayat per akun login).
   - Snapshot kontak pelanggan (`customer_name`, `customer_email`, `customer_phone`) serta detail permintaan (`title`, `description`) ikut disimpan langsung di tabel ini.
   - Status awal baris adalah `status = 'baru'`.
2. **Pembuatan Penawaran (`quotations` & `quotation_items`):**
   - Nomor dokumen penawaran (`quotation_number`) diambil dengan menaikkan `last_number` pada tabel `document_sequences` untuk `document_type = 'QUOTATION'` dan `period` bulan berjalan.
   - Jika penawaran dibuat dari permintaan jasa, kolom `service_request_id` pada `quotations` diisi dengan `id` dari `service_requests`.
   - Karena kolom `service_request_id` pada `quotations` memiliki constraint **`UNIQUE`**, maka **1 permintaan jasa hanya bisa dibuatkan maksimal 1 penawaran** (mencegah duplikasi penawaran untuk permintaan yang sama). Setelah penawaran dibuat, status pada `service_requests` berubah menjadi `'sudah_ditawarkan'`.
   - Penawaran juga tetap bisa dibuat langsung tanpa permintaan jasa karena `service_request_id` bersifat *nullable* (`String?`).
   - Rincian barang/jasa yang ditawarkan disimpan di tabel anak `quotation_items` (berelasi `ON DELETE CASCADE` ke `quotations.id` dan menunjuk `product_service_id` ke `products_services.id`).
3. **Siklus Status & Waktu Penawaran (`quotations`):**
   - `status = 'draf'`: Penawaran baru disusun oleh partner.
   - `status = 'terkirim'`: Penawaran dikirimkan ke pelanggan, dan kolom `sent_at` mencatat waktu pengiriman.
   - `status = 'disetujui'`: Pelanggan menyetujui penawaran, dan kolom `approved_at` mencatat waktu persetujuan.

---

### Tahap 2B: Alur Pesanan Produk Langsung (`orders` ➔ `order_items`)

Alur ini digunakan ketika pelanggan langsung melakukan checkout barang/produk tanpa melalui surat penawaran:

1. **Pembuatan Pesanan (`orders`):**
   - Nomor pesanan (`order_number`) di-generate melalui tabel `document_sequences` (`document_type = 'ORDER'`).
   - Baris pesanan mengikat `customer_id` (ke `customers.id`) dan `partner_id` (ke `partner_profiles.partner_id`).
   - Siklus status pesanan bergerak dari `'baru'` ➔ `'diproses'` ➔ `'selesai'` (atau `'dibatalkan'`), dan setiap perubahan status memperbarui timestamp `status_updated_at`.
2. **Rincian Item Pesanan (`order_items`):**
   - Setiap produk yang dibeli disimpan di `order_items` dengan mengacu ke `order_id` (`ON DELETE CASCADE`) dan `product_service_id`.

---

### Tahap 3: Alur Konversi ke Tagihan (`invoices` ➔ `invoice_items`)

Tabel `invoices` adalah titik temu (muara) penagihan dari **Penawaran yang Disetujui (`quotations`)** maupun **Pesanan Checkout (`orders`)**:

1. **Relasi 1-ke-1 Anti-Duplikat dari Sumber Transaksi:**
   - Tabel `invoices` memiliki dua kolom sumber yang keduanya bersifat *nullable* dan **`UNIQUE`**:
     - `quotation_id` (`String? @unique`): Diisi jika tagihan berasal dari konversi penawaran (`quotations.id`). Constraint `UNIQUE` memastikan 1 penawaran tidak pernah bisa dikonversi menjadi 2 invoice berbeda.
     - `order_id` (`String? @unique`): Diisi jika tagihan berasal dari pesanan produk (`orders.id`). Constraint `UNIQUE` memastikan 1 order hanya menghasilkan 1 invoice.
2. **Penyalinan Rincian Baris (`invoice_items`):**
   - Saat dokumen `invoices` dibuat (dengan nomor unik `invoice_number` dari `document_sequences` tipe `'INVOICE'`), rincian item dari `quotation_items` atau `order_items` disalin ke tabel `invoice_items`.
   - Penyimpanan nilai `quantity`, `unit_price`, `discount_amount`, `tax_rate`, `tax_amount`, `subtotal`, dan `total_amount` menggunakan tipe `Decimal(15,2)` pada `quotation_items`, `order_items`, dan `invoice_items` berfungsi sebagai **snapshot finansial**—sehingga jika di kemudian hari harga master di `products_services` berubah, nilai histori tagihan lama tidak ikut berubah.

---

### Tahap 4: Alur Sesi Pembayaran & Notifikasi Webhook (`payments` ➔ `webhook_events` ➔ `invoices`)

Setelah tagihan (`invoices`) terbit dengan status awal `'UNPAID'` / `'belum_lunas'`, proses pelunasan melalui payment gateway Midtrans Sandbox dicatat ke tabel **`payments`** dan **`webhook_events`**:

1. **Inisiasi & Retry Sesi Pembayaran (`payments`):**
   - Saat pelanggan menekan tombol bayar pada sebuah `invoices`, sistem membuat baris baru pada tabel `payments` yang berelasi `N:1` ke `invoices.id` (`fk_payments_invoice`, `ON DELETE RESTRICT`).
   - Setiap sesi pembayaran memiliki `midtrans_order_id` yang bersifat **`UNIQUE`** (misalnya `INV-202611-0001-S1`), `amount` (`Decimal(15,2)`), `status = 'pending'`, `snap_token`, dan `redirect_url`.
   - Relasi `1:N` dari `invoices` ke `payments` memungkinkan pelanggan melakukan **bayar ulang (*retry*)** dengan `midtrans_order_id` baru apabila sesi pembayaran sebelumnya berakhir `'expire'`, `'cancel'`, `'deny'`, atau `'failure'` tanpa ditolak oleh Midtrans (*"Order ID has already been taken"*).
2. **Pencatatan Audit & Idempotensi Webhook (`webhook_events`):**
   - Setiap callback HTTP yang dikirim oleh Midtrans ke endpoint webhook dicatat ke tabel `webhook_events` beserta JSON mentahnya pada kolom `raw_payload` (`Json` / `JSONB`) dan terhubung secara opsional ke `invoice_id` serta `payment_id` (`ON DELETE SET NULL`).
   - **Aturan Penamaan `event_key` & Partial Unique Index Anti-Lockout:**
     - **Webhook Pertama yang Sah (`signature_valid = true`, `processing_status = 'processed'`):** Menggunakan format kanonis `<transaction_id>:<transaction_status>` (misalnya `mid-tx-inv-202601-0001:settlement`).
     - **Webhook Duplikat / Replay (`processing_status = 'ignored_duplicate'`):** Jika `event_key` kanonis sudah ada dengan `signature_valid = true` dan `processing_status = 'processed'`, jejak audit replay dicatat dengan suffix unik `dup:<transaction_id>:<transaction_status>:<timestamp_atau_uuid>` sehingga setiap percobaan replay tetap tercatat di log tanpa menabrak constraint `UNIQUE (event_key)` dan tanpa menimpa `paid_at` atau `payment_method` pertama.
     - **Webhook Tidak Valid / Signature Palsu (`signature_valid = false`, `processing_status = 'rejected_signature' | 'rejected_amount'`):** Wajib menggunakan prefix `invalid:<midtrans_order_id>:<timestamp_atau_uuid>`. Dengan aturan ini (ditambah *partial unique index* `uq_webhook_events_valid_tx_status ON (midtrans_order_id, transaction_status) WHERE signature_valid = true AND processing_status = 'processed'`), kiriman webhook palsu dari pihak luar tidak akan pernah bisa mengunci (*lock-out*) `event_key` kanonis milik notifikasi Midtrans yang asli.
   - Kolom `gross_amount` disimpan sebagai `String` (`VARCHAR(30)`) apa adanya untuk keperluan verifikasi kriptografi `signature_key` SHA-512 (`signature_valid = true | false`). Jika signature tidak cocok atau nominal tidak sesuai `invoices.total_amount`, event dicatat dengan `processing_status = 'rejected_signature'` atau `'rejected_amount'` beserta `error_message`.
3. **Pelunasan Otomatis Tagihan (`payments` & `invoices`):**
   - Apabila `signature_valid = true`, nominal cocok, dan `transaction_status` bernilai `'settlement'` (atau `'capture'` dengan `fraud_status = 'accept'`), maka:
     - Pada `webhook_events`: `processing_status` menjadi `'processed'` dan `processed_at` diisi.
     - Pada `payments`: `status` diperbarui menjadi `'settlement'`/`'capture'`, `transaction_id`, `payment_type`, `fraud_status`, dan `paid_at` dicatat.
     - Pada `invoices`: `status` otomatis berubah menjadi `'PAID'` (`'lunas'`), serta `paid_at` dan `payment_method` diperbarui secara atomik.
   - Sebaliknya, jika `transaction_status` bernilai `'pending'`, `'deny'`, `'cancel'`, `'expire'`, atau `'failure'`, status pada `payments` diperbarui sesuai status tersebut namun `invoices.status` tetap dipertahankan `'UNPAID'` (`'belum_lunas'`).

---

## 4. Ringkasan Aturan Integritas (Constraints & Indexes) pada Skema

| Tabel | Constraint / Index Penting | Tujuan pada Skema Database |
| :--- | :--- | :--- |
| `partner_profiles` | `partner_id` (PK), `user_id` (UNIQUE), `idx_partner_profiles_is_verified` | Memastikan 1 akun user hanya memiliki 1 profil partner dan mempercepat filter partner terverifikasi. |
| `customers` | `email` (UNIQUE), `phone` (UNIQUE), `idx_customers_user_id` | Mencegah duplikasi kontak pelanggan dan mempercepat pencarian pelanggan berdasarkan akun login (`user_id`). |
| `products_services` | `sku` (UNIQUE), `fk_products_services_partner`, `fk_products_tax_rate` | Memastikan kode SKU unik dan setiap produk terikat ke partner serta tarif pajak yang valid. |
| `service_requests` | `idx_service_requests_partner_id`, `idx_service_requests_customer_user_id` | Mempercepat query daftar permintaan jasa masuk di halaman Partner dan riwayat permintaan jasa di halaman Customer. |
| `quotations` | `quotation_number` (UNIQUE), `service_request_id` (UNIQUE) | Mencegah nomor penawaran ganda dan memastikan 1 `service_requests` hanya menghasilkan maksimal 1 `quotations`. |
| `orders` | `order_number` (UNIQUE), `idx_orders_customer`, `idx_orders_partner_id` | Mencegah nomor order ganda dan mempercepat filter pesanan per pelanggan atau per partner. |
| `invoices` | `invoice_number` (UNIQUE), `quotation_id` (UNIQUE), `order_id` (UNIQUE), `invoices_status_check` | Mencegah tagihan ganda dari satu quotation/order yang sama dan menjaga validitas status (`UNPAID`, `PAID`, `belum_lunas`, `lunas`). |
| `payments` | `midtrans_order_id` (UNIQUE), `transaction_id` (UNIQUE), `fk_payments_invoice` (`ON DELETE RESTRICT`), `idx_payments_invoice_id`, `idx_payments_status` | Memastikan setiap sesi Snap Midtrans memiliki ID order unik, mendukung retry pembayaran per invoice, mencegah penghapusan invoice yang sudah memiliki riwayat pembayaran, dan menjaga status sesi (`pending`, `settlement`, `capture`, `deny`, `cancel`, `expire`, `failure`). |
| `webhook_events` | `event_key` (UNIQUE), `uq_webhook_events_valid_tx_status` (Partial UNIQUE `WHERE signature_valid = true AND processing_status = 'processed'`), `fk_webhook_events_invoice` & `fk_webhook_events_payment` (`ON DELETE SET NULL`), `idx_webhook_events_invoice_id`, `idx_webhook_events_payment_id`, `idx_webhook_events_midtrans_order_id`, `idx_webhook_events_transaction_id` | Menjamin idempotensi pemrosesan webhook Midtrans yang sah tanpa membiarkan webhook palsu mengunci transaksi asli, menyimpan jejak audit `raw_payload` JSONB (termasuk event `ignored_duplicate` & `rejected_*`), dan mempercepat penelusuran histori callback. |
| `document_sequences` | `uq_document_sequence` (`document_type`, `period`) | Memastikan hanya ada 1 baris penghitung nomor urut untuk setiap jenis dokumen pada periode bulan (`YYYYMM`) yang sama. |
| `*_items` (`quotation_items`, `order_items`, `invoice_items`) | `onDelete: Cascade` ke tabel induk dokumen, `onDelete: NoAction/Restrict` ke `products_services` | Jika kepala dokumen dihapus maka baris item ikut terhapus, tetapi produk di `products_services` tidak boleh dihapus jika sudah pernah dipakai di baris transaksi. |
