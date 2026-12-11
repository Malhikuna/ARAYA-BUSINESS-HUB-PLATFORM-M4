# BRD Modul M4 — Penawaran & Tagihan Penjualan

**Araya Business Hub Platform** | Kelompok A4 | 2 Desember 2026 — *Revisi v4.2 (Final): Pembatasan Akses Admin, Isolasi Pelanggan per Partner, Revisi Penawaran, Customer Tanpa Akun, Kode Lacak, & Jatuh Tempo 7 Hari*

---

## Ringkasan

Modul M4 membuat setiap transaksi partner tercatat dari permintaan atau checkout sampai pesanan selesai, dengan tagihan yang lunas otomatis lewat payment gateway. Partner menjual satu tipe usaha (produk atau jasa). Customer tidak perlu akun: produk dibeli lewat checkout M5, sedangkan jasa diminta lewat form permintaan, lalu partner mengirim penawaran PDF lewat WhatsApp dan mencatat persetujuan customer. Setiap invoice memuat kode lacak untuk membayar dan memantau pesanan, dan order baru terbentuk setelah invoice lunas.

Dokumen ini menjelaskan kebutuhan bisnis M4 sebelum diturunkan menjadi kebutuhan sistem di Dokumen Teknis Bab 2. Isinya menjawab apa yang dibutuhkan bisnis dan mengapa, bukan bagaimana sistem membangunnya.

---

## Latar Belakang dan Masalah Bisnis

Araya Business Hub menghimpun banyak unit usaha dan partner dalam satu platform. Tanpa modul transaksi bersama, setiap partner mencatat penawaran, tagihan, dan pesanan dengan caranya sendiri.

Masalah yang diselesaikan M4:

| Masalah saat ini | Dampak bisnis |
| :--- | :--- |
| Penawaran dan tagihan dibuat manual di luar platform | Transaksi tidak tercatat rapi dan sulit ditelusuri |
| Permintaan jasa masuk lewat chat pribadi dan mudah terlewat | Calon customer jasa tidak ditindaklanjuti |
| Invoice bisa terbit sebelum customer setuju | Sengketa harga dan tagihan yang tidak diakui customer |
| Pesanan dikerjakan sebelum dibayar | Partner rugi waktu dan biaya bila customer tidak membayar |
| Pembayaran dicek manual dari bukti transfer | Konfirmasi lambat dan rawan bukti palsu |
| Customer harus menghubungi partner untuk tahu progres pesanan | Beban layanan partner naik dan customer tidak puas |
| Katalog mencampur atribut produk dan jasa | Partner jasa mengisi kolom yang tidak relevan, seperti stok dan berat |

---

## Tujuan Bisnis dan Ukuran Keberhasilan

Keberhasilan diukur saat demo Sprint Review dan integration test di server bersama. Angka target di bawah adalah usulan kelompok dan perlu disepakati PO.

| ID | Tujuan bisnis | Ukuran keberhasilan |
| :--- | :--- | :--- |
| `TB-01` | Semua transaksi partner tercatat di satu tempat | 100% invoice berasal dari penawaran yang disetujui atau dari checkout M5; tidak ada invoice tanpa sumber |
| `TB-02` | Tagihan hanya terbit untuk penawaran yang sudah disetujui customer | 0 invoice dari penawaran berstatus Draf atau Terkirim |
| `TB-03` | Pembayaran terkonfirmasi tanpa verifikasi manual | Status Lunas berubah dari notifikasi gateway tanpa aksi partner |
| `TB-04` | Customer tahu status pembayaran dan progres pesanan tanpa bertanya ke partner | Customer melihat status invoice, status order, dan waktu perubahan terakhir di halaman Lacak pesanan dengan kode lacak |
| `TB-05` | Permintaan jasa customer tidak tercecer dan cepat ditindaklanjuti | Setiap permintaan dari M5 tercatat di halaman Permintaan partner tujuan dan berubah menjadi Sudah ditawarkan setelah penawaran dibuat |
| `TB-06` | Katalog partner hanya memuat yang relevan dengan usahanya | Partner jasa tidak melihat kolom stok, SKU, atau berat; partner produk tidak melihat menu Permintaan dan Penawaran |
| `TB-07` | Partner hanya memproses pesanan yang sudah dibayar | 0 order dari invoice Belum lunas; order Baru terbentuk otomatis saat invoice Lunas |

---

## Lingkup

M4 mengurus transaksi dari katalog partner sampai pesanan selesai. Pendaftaran partner, login, katalog publik, dan dashboard milik modul lain.

| Termasuk | Tidak termasuk |
| :--- | :--- |
| Katalog produk atau jasa partner, sesuai tipe usahanya | Pendaftaran partner, pendaftaran customer, dan pemilihan tipe usaha (M3); impor CSV katalog (ditiadakan sesuai desain Figma) |
| Data pelanggan milik partner | Akun, login, dan hak akses partner (M1); customer tidak memakai akun |
| Permintaan jasa dari form M5 dan tindak lanjutnya oleh partner jasa | Katalog publik, keranjang, form checkout, form permintaan, dan tampilan halaman Lacak pesanan (M5) |
| Penawaran jasa dalam bentuk PDF, pengiriman ke WhatsApp, dan pencatatan persetujuan customer oleh partner | Kerangka dashboard (M2); M4 hanya mengirim data |
| Invoice berkode lacak dari penawaran yang disetujui atau dari checkout | Pembayaran sungguhan (produksi), refund, dan cicilan |
| Pembayaran invoice lewat Midtrans sandbox, yang sekaligus membentuk order | Pengiriman barang, pelacakan kurir, dan WhatsApp Business API (penawaran dan invoice dikirim lewat tautan `wa.me`) |
| Status order Baru, Diproses, Selesai beserta waktunya, dan data pelacakan pesanan berdasarkan kode lacak | Pajak penjualan, laporan penjualan, dan pembatalan order: belum ada user story |

---

## Pemangku Kepentingan

Tiga aktor memakai M4 secara langsung; sisanya menentukan atau bergantung pada M4.

| Pemangku kepentingan | Peran terhadap M4 | Kepentingan utama |
| :--- | :--- | :--- |
| **Partner** | Aktor: menjual produk atau jasa | Katalog sesuai usahanya, permintaan jasa tidak terlewat, tagihan sah, pembayaran cepat terkonfirmasi |
| **Customer (tanpa akun)** | Aktor: meminta jasa atau membeli produk, menyampaikan persetujuan lewat WhatsApp, membayar, memantau pesanan | Bertransaksi tanpa mendaftar, membayar dengan mudah, dan tahu status pembayaran serta progres pesanan |
| **Administrator Penjualan** | Aktor: mengelola data produk/jasa dan pelanggan milik semua partner | Data produk dan pelanggan seluruh partner rapi dan lengkap |
| **Product Owner (dosen)** | Menetapkan urutan backlog dan menyetujui AC tambahan | Increment yang bisa didemokan tiap sprint |
| **Kelompok A3 (M3)** | Penyedia data partner dan tipe usaha | Kontrak data partner dipakai dengan benar |
| **Kelompok A5 (M5)** | Pemakai API checkout, API permintaan jasa, dan API lacak pesanan | Kontrak checkout, permintaan, dan lacak stabil dan terdokumentasi |
| **Kelompok A1 (M1), A2 (M2)** | Penyedia autentikasi partner dan administrator; penerima data dashboard | Izin `m4.*` per peran dan format data dashboard disepakati |
| **Superadmin, Admin organisasi** | Pengelola platform dan organisasi di M1 | Bukan aktor M4; mengatur siapa yang boleh memakai M4 |

---

## Proses Bisnis Usulan

Transaksi masuk lewat dua jalur sesuai tipe usaha, dan customer tidak perlu login. Jalur produk: customer checkout dari katalog M5, lalu M4 membuat invoice berkode lacak. Jalur jasa: customer mengisi form permintaan di M5, partner jasa membuat penawaran, mengirim PDF-nya lewat WhatsApp, mencatat persetujuan customer, lalu membuat invoice berkode lacak dan mengirimkannya lewat WhatsApp. Kedua jalur bertemu di halaman Lacak pesanan M5: customer membayar, order terbentuk setelah lunas, lalu partner memprosesnya sampai selesai.

```mermaid
flowchart TD
  subgraph JalurProduk ["1. Jalur Produk"]
    A["Customer Checkout di M5 (Tanpa Login)"] --> B["M4 Terbitkan Invoice Belum Lunas + Kode Lacak 8 Digit"]
  end
  subgraph JalurJasa ["2. Jalur Jasa"]
    C["Customer Kirim Permintaan M5"] --> D["Partner Buat Penawaran & Unduh PDF"]
    D --> E["Kirim ke WhatsApp & Partner Catat Disetujui"]
    E --> F["Partner Buat Invoice Belum Lunas + Kode Lacak 8 Digit"]
  end
  B --> G["Customer Buka Lacak Pesanan M5 dengan Kode Lacak"]
  F --> G
  G --> H["Pembayaran via Midtrans Sandbox"]
  H --> I["Webhook Valid: Invoice Lunas & Order Baru Terbentuk"]
  I --> J["Partner Proses Order: Baru → Diproses → Selesai"]
```

*Gambar 1. Proses bisnis to-be M4: jalur produk dan jalur jasa.*

Penawaran hanya dipakai pada jalur jasa, karena harga jasa perlu disesuaikan dengan permintaan customer. Persetujuan disampaikan customer lewat WhatsApp dan dicatat partner. Rincian per langkah ada di activity diagram UC-01 sampai UC-09 di Dokumen PPL dan Dokumen Teknis Bab 2.2.

---

## Kebutuhan Bisnis

Setiap kebutuhan bisnis diturunkan ke User Story dan use case di Dokumen Teknis. Prioritas memakai MoSCoW: **Must** wajib untuk proyek ini, **Should** penting tetapi bisa ditunda tanpa menggagalkan tujuan.

| ID | Kebutuhan bisnis | Prioritas | User Story / Use Case |
| :--- | :--- | :--- | :--- |
| `BRQ-01` | Partner mencatat produk atau jasa sesuai tipe usaha yang dipilih saat mendaftar | Must | `M4-US1` / `UC-01` |
| `BRQ-02` | Partner dan Administrator mencatat data pelanggan sebagai dasar penawaran dan transaksi | Must | `M4-US1` / `UC-02` |
| `BRQ-03` | Data yang tidak lengkap tidak boleh tersimpan | Must | `M4-US1 AC-2` / `UC-01, UC-02` |
| `BRQ-04` | Permintaan jasa dari customer di M5 diterima partner jasa tujuan dan ditindaklanjuti | Must | `M4-US3` / `UC-03` |
| `BRQ-05` | Partner jasa membuat penawaran dari permintaan (hanya berisi jasa), mengunduhnya sebagai PDF, dan mengirimkannya ke WhatsApp customer | Must | `M4-US2 AC-4, AC-5` / `UC-04` |
| `BRQ-06` | Partner mencatat persetujuan penawaran yang disampaikan customer lewat WhatsApp | Must | `M4-US2 AC-3` / `UC-05` |
| `BRQ-07` | Invoice hanya terbit dari penawaran yang disetujui atau dari checkout M5, dan memuat kode lacak 8 digit acak | Must | `M4-US2 AC-1, AC-2` / `UC-06` |
| `BRQ-08` | Customer membayar invoice lewat payment gateway tanpa login; status lunas berubah otomatis dan order Baru terbentuk | Must | `M4-US4 AC-1` / `UC-07` |
| `BRQ-09` | Pembayaran yang gagal tidak mengubah status tagihan dan tidak membuat order | Must | `M4-US4 AC-2` / `UC-07` |
| `BRQ-10` | Partner memperbarui progres pesanan, dan waktu setiap perubahan tercatat | Must | `M4-US5 AC-1` / `UC-08` |
| `BRQ-11` | Pesanan yang selesai tidak dapat diubah lagi | Must | `M4-US5 AC-2` / `UC-08` |
| `BRQ-12` | Customer melacak status invoice dan status order dengan kode lacak dari invoice, tanpa login | Must | `M4-US5 AC-3` / `UC-09` |
| `BRQ-13` | Checkout produk di M5 menghasilkan invoice dan kode lacak di M4 | Must | `Kontrak M5-US4` |
| `BRQ-14` | Ringkasan penjualan tersedia untuk dashboard bersama | Should | `Kontrak M2-US2` |

---

## Aturan Bisnis

Aturan ini berlaku apa pun tampilannya, termasuk bila sistem dipanggil langsung lewat API.

| ID | Aturan | Sumber |
| :--- | :--- | :--- |
| `BR-01` | Partner memilih satu tipe usaha, produk atau jasa, saat mendaftar | Keputusan tim, M3-US1 |
| `BR-02` | Setiap item mewarisi tipe usaha partner pemiliknya; item dengan tipe lain ditolak. Saat Administrator menambah katalog, wajib memilih partner pemilik di urutan pertama dan tipe item otomatis mengikuti tipe usaha partner tersebut (tidak dapat diganti pada mode ubah) | Keputusan tim |
| `BR-03` | Partner hanya melihat menu, form, dan data miliknya (termasuk data pelanggan milik partnernya); Administrator hanya mengelola data produk/jasa dan pelanggan milik semua partner (`UC-01`, `UC-02`) dengan memilih partner pemilik saat input (dan dikunci pada mode ubah), tanpa akses ke permintaan, penawaran, invoice, dan order | Keputusan tim, `NFR-01` |
| `BR-04` | Data produk, jasa, atau pelanggan yang kolom wajibnya kosong ditolak. Pada master pelanggan, kolom wajib cukup Nama dan Nomor WhatsApp dengan format tunggal Indonesia `+62` (10–14 digit termasuk kode negara `62`, contoh `+62 812 3456 7890`; email dan alamat bersifat opsional; alamat wajib hanya saat checkout produk). Penambahan katalog dilakukan lewat formulir standar (impor CSV ditiadakan sesuai desain Figma) | `M4-US1 AC-2` |
| `BR-05` | Ganti tipe usaha lewat pengajuan di M3 dan verifikasi admin, ditolak selama ada order Baru atau Diproses; item tipe lama dinonaktifkan, tidak dihapus | Keputusan tim |
| `BR-06` | Penawaran dibuat dari permintaan customer dan berstatus Draf (hanya 3 status: Draf, Terkirim, Disetujui — tanpa status Ditolak dan tanpa fitur hapus Draf); harga satuan terisi default dari katalog namun boleh diubah partner tanpa mengubah harga katalog; menjadi Terkirim saat partner mengunduh PDF dan mengirimnya lewat WhatsApp; penawaran boleh direvisi selama belum Disetujui (revisi saat Terkirim mengembalikannya ke Draf dan mengosongkan `sent_at` sehingga PDF wajib dikirim ulang); menjadi Disetujui saat partner menandai persetujuan customer lewat WhatsApp dan setelah itu terkunci | `M4-US2 AC-3, AC-4, AC-5` |
| `BR-07` | Invoice hanya dibuat dari penawaran Disetujui atau dari checkout M5 (setelah jumlah checkout lolos validasi stok), berstatus Belum lunas, memiliki jatuh tempo default 7 hari kalender, dan memuat kode lacak 8 digit acak yang unik; order belum dibuat pada tahap ini. Bila melewati jatuh tempo, status tetap Belum lunas (tanpa status Kedaluwarsa), hanya diberi penanda visual merah "Lewat jatuh tempo" dan customer tetap dapat membayar | `M4-US2 AC-1, AC-2` |
| `BR-08` | Status Lunas hanya diubah oleh notifikasi gateway yang valid, dan saat itu sistem membuat order Baru; pembayaran gagal tidak mengubah status dan tidak membuat order | `M4-US4 AC-1, AC-2` |
| `BR-09` | Order hanya ada setelah invoice Lunas; statusnya bergerak Baru → Diproses → Selesai; Selesai bersifat final; setiap perubahan dicatat waktunya | `M4-US5 AC-1, AC-2` |
| `BR-10` | Customer tidak memakai akun; data pesanan hanya dapat dibuka dengan kode lacak pada invoice, dan yang tampil hanya status invoice, status order, dan waktu perubahan terakhir | `M4-US5 AC-3`, keputusan tim |
| `BR-11` | Checkout produk wajib menyertakan nama, nomor WhatsApp, dan alamat pengiriman, serta menolak jumlah yang melebihi stok saat ini (validasi saja; pengurangan stok dikelola manual oleh partner di katalog); form permintaan jasa wajib menyertakan nama dan nomor WhatsApp (dicocokkan lintas format ke standar tunggal `+62`) | Keputusan tim |
| `BR-12` | Setiap dokumen bernomor unik: permintaan `PMT-`, penawaran `PNW-`, invoice `INV-`, order `ORD-`; kode lacak berupa 8 digit acak (bukan berurutan) yang unik per invoice | Keputusan tim |
| `BR-13` | Menu Permintaan dan Penawaran hanya untuk partner jasa; penawaran hanya berisi jasa; satu permintaan hanya punya satu penawaran | `M4-US1 AC-3`, `M4-US2 AC-4`, `M4-US3 AC-2` |
| `BR-14` | Permintaan dari M5 hanya tampil di partner tujuan, berstatus Baru lalu Sudah ditawarkan setelah penawarannya disimpan | `M4-US3 AC-1, AC-2, AC-3` |

---

## Asumsi, Batasan, dan Ketergantungan

### Asumsi

- Tipe usaha melekat di level partner, bukan di unit usaha M2. Perlu dikonfirmasi ke A2 dan A3.
- Customer tidak perlu akun: cukup nama dan nomor WhatsApp saat checkout atau mengirim permintaan, lalu memakai kode lacak 8 digit dari invoice untuk membayar dan melacak pesanan.
- Penawaran dan invoice dikirim lewat tautan WhatsApp (`wa.me`) yang dibuka partner; PDF penawaran dilampirkan partner secara manual. Sistem mencatat status Terkirim saat tombol ditekan, bukan saat pesan diterima.

### Batasan

- Proyek berjalan 2 sprint, masing-masing 4 minggu.
- Pembayaran hanya mode sandbox Midtrans; tidak ada uang sungguhan.
- Tampilan wajib mengikuti Panduan UI Bersama v1.0, termasuk lima warna status baku.

### Ketergantungan

| Dari | Yang dibutuhkan M4 | Dibutuhkan untuk |
| :--- | :--- | :--- |
| **M3 (A3)** | Data partner: `partner_id`, `tipe_usaha`, status verifikasi | Katalog sesuai tipe (`BRQ-01`) |
| **M1 (A1)** | Login dan izin `m4.*` untuk Partner dan Administrator | Semua fitur Partner dan Administrator |
| **M5 (A5)** | Pemanggilan API checkout, API permintaan jasa, dan API lacak pesanan; tampilan halaman Lacak pesanan | Invoice produk (`BRQ-13`), permintaan jasa (`BRQ-04`), pembayaran dan pelacakan (`BRQ-08`, `BRQ-12`) |
| **M2 (A2)** | Format data dashboard | Ringkasan penjualan (`BRQ-14`) |
| **Midtrans** | Akun sandbox, server key, notifikasi webhook | Pembayaran otomatis (`BRQ-08`) |

---

## Risiko dan Mitigasi

Risiko terbesar ada di ketergantungan antarkelompok, karena DoR mewajibkan kontrak disepakati sebelum Sprint Planning.

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Kontrak data partner dari M3 belum siap di Sprint 1 | Tipe usaha tidak bisa dibaca | Stub data partner di M4, diganti saat API M3 siap |
| Kode lacak diketahui orang lain atau ditebak | Status pesanan customer terlihat oleh orang lain | Kode 8 digit acak, pembatasan percobaan (*rate limit*), dan hanya status yang ditampilkan tanpa data pribadi |
| Form permintaan M5 tidak mengirim partner tujuan | Permintaan tidak bisa diarahkan ke partner jasa yang benar | Sepakati kontrak permintaan dengan A5: wajib `partner_id` dan nomor WhatsApp |
| Keranjang M5 berisi item dari beberapa partner | Satu invoice untuk banyak partner sulit dibayar dan diproses | Sepakati dengan A5: checkout dipecah satu invoice per partner (`U-02`) |
| Customer tidak membalas atau tidak menyetujui penawaran | Penawaran menggantung dan partner tidak bisa menagih | Penawaran punya masa berlaku; partner menanyakan ulang lewat WhatsApp dan hanya menandai Disetujui setelah ada jawaban |
| Notifikasi Midtrans palsu | Invoice berstatus Lunas tanpa pembayaran | Verifikasi signature di setiap notifikasi (`NFR-03`) |
| Webhook Midtrans tidak bisa menjangkau server uji | Status tidak berubah saat demo | Deploy ke server ber-URL publik sebelum Sprint 2 dimulai |

---

## Keputusan yang Masih Terbuka

Lima usulan sudah dipakai di Dokumen PPL dan Dokumen Teknis sebagai rancangan, tetapi belum diputuskan.

| ID | Usulan | Diputuskan oleh |
| :--- | :--- | :--- |
| `U-01` | Order Baru terbentuk otomatis setelah invoice Lunas, sehingga partner hanya memproses pesanan yang sudah dibayar | PO |
| `U-02` | Satu checkout hanya untuk satu partner; keranjang lintas partner dipecah per partner | PO, A5 |
| `U-03` | Customer otomatis tercatat sebagai pelanggan milik masing-masing partner saat mengirim permintaan atau checkout, dicocokkan dari pasangan (`partner_id`, nomor WhatsApp); nomor sama di dua partner tercatat sebagai dua data pelanggan terpisah | PO |
| `U-04` | Customer tidak memakai akun; pembayaran dan pelacakan memakai kode lacak 8 digit pada invoice | PO, A5 |
| `U-05` | Persetujuan penawaran disampaikan customer lewat WhatsApp dan dicatat partner di sistem | PO |

- [ ] Konfirmasi ke PO: AC tambahan `M4-US1 AC-3`, `M4-US2 AC-3` sampai `AC-5` (termasuk skenario tambahan "Mengubah penawaran" pada `UC-04`), `M4-US5 AC-3`, story baru `M4-US3`, serta usulan `U-01` sampai `U-05`
- [ ] Konfirmasi ke A2 dan A3: tipe usaha melekat di partner, bukan unit usaha
- [ ] Sepakati kontrak data partner dengan A3, serta kontrak checkout, permintaan jasa, dan halaman Lacak pesanan dengan A5

---

## Glosarium

| Istilah | Arti |
| :--- | :--- |
| **Tipe usaha** | Jenis yang dijual partner: produk atau jasa, dipilih satu kali saat mendaftar di M3 |
| **Permintaan jasa** | Form dari customer di M5 (judul permintaan dan nomor WhatsApp); status Baru atau Sudah ditawarkan |
| **Penawaran (quotation)** | Daftar jasa dan harga untuk satu permintaan, dikirim sebagai PDF; status Draf, Terkirim, atau Disetujui |
| **Invoice** | Tagihan bernomor unik yang memuat kode lacak; status Belum lunas atau Lunas |
| **Kode lacak** | 8 digit acak pada invoice untuk membayar dan melacak pesanan di halaman Lacak pesanan M5 |
| **Order** | Pesanan yang diproses partner, terbentuk setelah invoice lunas; status Baru, Diproses, atau Selesai |
| **Customer** | Pembeli tanpa akun; dikenali dari nama dan nomor WhatsApp |
| **Nomor dokumen** | Kode unik: `PMT-` (permintaan), `PNW-` (penawaran), `INV-` (invoice), `ORD-` (order) |
| **Midtrans sandbox** | Payment gateway mode uji, tanpa uang sungguhan |
| **MoSCoW** | Cara memberi prioritas: Must, Should, Could, Won't |

---

## Persetujuan

| Peran | Nama | Tanggal | Tanda tangan |
| :--- | :--- | :--- | :--- |
| Product Owner | Dr. Ayi Purbasari, ST., MT. | | |
| Sistem Analis, Kelompok A4 | Desi Hafita Ashri | | |
| Scrum Master, Kelompok A4 | Hikmal Maulana | | |

*Acuan: Studi Kasus Capstone Kelas A, Dokumen PPL Modul 4 (revisi 2 Desember 2026), Panduan UI Bersama v1.0 (5 Okt 2026), dan Dokumen Teknis M4.*
