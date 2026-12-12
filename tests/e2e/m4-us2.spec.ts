import { test, expect, Page } from '@playwright/test';

async function openSidebarAndGoTo(page: Page, menuPattern: RegExp, expectedUrl: RegExp) {
  await page.goto('/produk', { waitUntil: 'networkidle' });
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 768) {
    await page.getByRole('button', { name: /buka menu sidebar/i }).click();
  }
  await page
    .getByRole('navigation', { name: 'Menu modul penjualan' })
    .last()
    .getByRole('link', { name: menuPattern })
    .click();
  await expect(page).toHaveURL(expectedUrl);
}

test.describe('Modul 4 - US2: Penawaran (Quotation) & Pembuatan Invoice', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('araya_dev_active_role', 'PARTNER_SERVICE');
      localStorage.setItem('araya_partner_tipe_usaha', 'jasa');
    });
  });

  // Skenario 1: TC-M4US2-01 (AC4) Prefill Form Tambah Penawaran Jasa & Kalkulasi Otomatis
  test('TC-M4US2-01: Form Tambah Penawaran menghitung subtotal otomatis saat item dan kuantitas diisi', async ({ page }) => {
    await openSidebarAndGoTo(page, /^Permintaan/, /\/permintaan$/);

    // Klik permintaan pertama di sisi kiri baris (hindari link WhatsApp di tengah baris)
    await page
      .getByRole('button', { name: /lihat detail permintaan/i })
      .first()
      .click({ position: { x: 15, y: 15 } });
    await expect(page).toHaveURL(/\/permintaan\//);

    // Di halaman detail, klik link Buat penawaran
    await page.getByRole('link', { name: 'Buat penawaran', exact: true }).click();
    await expect(page).toHaveURL(/\/penawaran\/tambah\?request_id=/);

    // Pilih item jasa aktif pada baris 1 (SelectDropdown v4.2)
    const serviceDropdown = page.getByRole('combobox', { name: 'Pilih jasa baris 1' });
    await expect(serviceDropdown).toBeVisible();
    await serviceDropdown.click();
    await page.getByRole('option').nth(1).click();

    const qtyInput = page.getByRole('textbox', { name: 'Jumlah jasa baris 1' });
    await expect(qtyInput).toBeVisible();
    await qtyInput.fill('2');

    // Verifikasi ringkasan kalkulasi di sidebar tidak lagi Rp 0
    const totalRow = page.getByText('Total penawaran').locator('..').locator('span, div').last();
    await expect(totalRow).toBeVisible();
    await expect(totalRow).not.toHaveText('Rp 0');
  });

  // Skenario 2: TC-M4US2-02 (AC2) Proteksi Penawaran Belum Disetujui (Status Draf)
  test('TC-M4US2-02: Penawaran berstatus Draf tidak menyediakan tombol Buat invoice sebelum disetujui', async ({ page }) => {
    await openSidebarAndGoTo(page, /^Penawaran/, /\/penawaran$/);

    // Filter tab Draf lalu buka detail penawaran Draf pertama
    const drafTab = page.getByRole('button', { name: /^Draf/ });
    await expect(drafTab).toBeVisible();
    await drafTab.click();

    await page.getByRole('button', { name: /lihat detail penawaran/i }).first().click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/\/penawaran\/lihat\//);

    // Pada status Draf, tombol Kirim ke WhatsApp tampil dan tombol Buat invoice dinonaktifkan
    await expect(page.getByRole('button', { name: /kirim ke whatsapp/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /buat invoice/i })).toBeDisabled();
  });

  // Skenario 3: TC-M4US2-03 (AC1/AC3) Penawaran Disetujui Menampilkan Status Disetujui
  test('TC-M4US2-03: Penawaran berstatus Disetujui dapat dibuka dan menampilkan status Disetujui', async ({ page }) => {
    await openSidebarAndGoTo(page, /^Penawaran/, /\/penawaran$/);

    const approvedTab = page.getByRole('button', { name: /^Disetujui/ });
    await expect(approvedTab).toBeVisible();
    await approvedTab.click();

    await page.getByRole('button', { name: /lihat detail penawaran/i }).first().click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/\/penawaran\/lihat\//);
    await expect(page.getByText(/disetujui/i).first()).toBeVisible();
  });
});
