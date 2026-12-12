import { test, expect } from '@playwright/test';

test.describe('Modul 4 - US1: Input Data Produk/Jasa & Pelanggan', () => {
  // Skenario 1: TC-M4-01 (M4-US1-AC1)
  test('TC-M4-01: Input data produk/pelanggan valid (Berhasil Disimpan)', async ({ page }) => {
    // 0. Set role Partner Jasa agar kategori Jasa & partner_id terisi otomatis (v4.2)
    await page.addInitScript(() => {
      localStorage.setItem('araya_dev_active_role', 'PARTNER_SERVICE');
      localStorage.setItem('araya_partner_tipe_usaha', 'jasa');
    });

    // 1. Buka halaman form tambah jasa dan tunggu sampai siap
    await page.goto('/produk/tambah?mode=Jasa', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /tambah jasa/i })).toBeVisible();

    // 2. Isi form dengan data valid
    await page.locator('#unit').click();
    await page.getByRole('option', { name: 'Paket', exact: true }).click();
    await page.fill('input[name="name"]', 'Produk Layanan IT Test');
    await page.fill('input[name="price"]', '150000');
    await page.getByRole('textbox', { name: /deskripsi/i }).fill('Layanan konsultasi dan audit IT profesional untuk pengujian E2E.');

    // 3. Klik tombol simpan & konfirmasi modal
    await page.click('button[type="submit"]');
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, simpan' }).click();

    // 4. Verifikasi redirect ke /produk dan data muncul di daftar (tabel Desktop / kartu Mobile)
    await expect(page).toHaveURL(/\/produk$/);
    await expect(page.getByRole('main')).toContainText('Produk Layanan IT Test');
  });

  // Skenario 2: TC-M4-02 (M4-US1-AC2)
  test('TC-M4-02: Tolak input data jika tidak lengkap (Peringatan Validasi)', async ({ page }) => {
    // 1. Buka halaman form tambah produk/pelanggan
    await page.goto('/produk/tambah');

    // 2. Kosongkan kolom wajib dan langsung klik simpan
    await page.click('button[type="submit"]');

    // 3. Verifikasi Hasil yang Diharapkan (AC2)
    // - Sistem menolak simpan dan menampilkan pesan error validasi
    const errorMessage = page.locator('.text-red-500, .error-message, [role="alert"]');
    await expect(errorMessage.first()).toBeVisible();
  });
});
