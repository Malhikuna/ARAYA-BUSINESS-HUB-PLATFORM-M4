import { test, expect, Page } from '@playwright/test';

type RoleOption = 'ADMIN' | 'PARTNER_PRODUCT' | 'PARTNER_SERVICE';

const ROLE_TIPE_USAHA: Record<RoleOption, string | null> = {
  ADMIN: null,
  PARTNER_PRODUCT: 'produk',
  PARTNER_SERVICE: 'jasa',
};

async function setDevRole(page: Page, role: RoleOption) {
  const tipeUsaha = ROLE_TIPE_USAHA[role];
  await page.addInitScript(
    ({ targetRole, targetTipe }) => {
      localStorage.setItem('araya_dev_active_role', targetRole);
      if (targetTipe) {
        localStorage.setItem('araya_partner_tipe_usaha', targetTipe);
      } else {
        localStorage.removeItem('araya_partner_tipe_usaha');
      }
    },
    { targetRole: role, targetTipe: tipeUsaha }
  );
}

async function openSidebarIfMobile(page: Page) {
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 768) {
    const toggleBtn = page.getByRole('button', { name: /buka menu sidebar/i });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
  }
}

test.describe('PRO-313: Menu Adaptif M3 (M4-US1 AC3) & Permintaan Jasa M5->M4 (M4-US3)', () => {
  test('TC-M4US1-07 (Partner Produk): Menyembunyikan menu Permintaan/Penawaran & blokir akses /permintaan', async ({
    page,
  }) => {
    await setDevRole(page, 'PARTNER_PRODUCT');
    await page.goto('/produk');
    await expect(page).toHaveURL(/\/produk$/);

    await openSidebarIfMobile(page);
    const nav = page.getByRole('navigation', { name: 'Menu modul penjualan' }).last();
    await expect(nav.getByRole('link', { name: 'Produk', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Pelanggan', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Invoice', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Order', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Permintaan', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Penawaran', exact: true })).toHaveCount(0);

    // Guard BR-13: Akses langsung /permintaan harus diarahkan kembali ke /produk
    await page.goto('/permintaan');
    await expect(page).toHaveURL(/\/produk$/);
  });

  test('TC-M4US1-07 (Partner Jasa): Menampilkan menu Jasa, Permintaan, dan Penawaran', async ({ page }) => {
    await setDevRole(page, 'PARTNER_SERVICE');
    await page.goto('/produk');
    await expect(page).toHaveURL(/\/produk$/);

    await openSidebarIfMobile(page);
    const nav = page.getByRole('navigation', { name: 'Menu modul penjualan' }).last();
    await expect(nav.getByRole('link', { name: 'Jasa', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Permintaan/ })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Penawaran', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Invoice', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Order', exact: true })).toBeVisible();
  });

  test('TC-M4US3-01..03: Simulator M5 menolak Partner Produk (403) & menyimpan Permintaan Jasa (201) hingga detail', async ({
    page,
  }) => {
    await setDevRole(page, 'PARTNER_SERVICE');
    await page.goto('/produk');
    await openSidebarIfMobile(page);
    await page.getByRole('navigation', { name: 'Menu modul penjualan' }).last().getByRole('link', { name: /^Permintaan/ }).click();
    await expect(page).toHaveURL(/\/permintaan$/);
    await expect(page.getByRole('heading', { name: /daftar permintaan/i })).toBeVisible();

    await page.getByRole('button', { name: /simulasi form m5/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // 1. Uji negatif BR-13: kirim ke Partner Produk harus ditolak (HTTP 422/403)
    await dialog.locator('#m5-partner').click();
    await page.getByRole('option', { name: /Partner Produk/i }).first().click();
    await dialog.getByRole('button', { name: /kirim ke m4/i }).click();
    await expect(dialog.getByRole('alert')).toContainText(/HTTP (403|422)/);

    // 2. Uji positif M4-US3 AC1: kirim ke Partner Jasa terverifikasi -> 201 Baru
    const uniqueTitle = `Audit Sistem E2E PRO-313 ${Date.now()}`;
    await dialog.locator('#m5-partner').click();
    await page.getByRole('option', { name: /Partner Jasa Terverifikasi/i }).first().click();
    await dialog.locator('#m5-title').fill(uniqueTitle);
    await dialog.getByRole('button', { name: /kirim ke m4/i }).click();

    await expect(dialog.getByRole('alert')).toContainText('HTTP 201');
    const detailLink = dialog.getByRole('link', { name: /buka detail permintaan/i });
    await expect(detailLink).toBeVisible();
    await detailLink.click();

    // 3. Verifikasi detail permintaan berstatus Baru & tombol Buat penawaran menuju prefill request_id
    await expect(page).toHaveURL(/\/permintaan\/[0-9a-f-]+$/i);
    await expect(page.getByRole('heading', { name: uniqueTitle })).toBeVisible();
    const createQuoteLink = page.getByRole('link', { name: 'Buat penawaran', exact: true });
    await expect(createQuoteLink).toBeVisible();
    await expect(createQuoteLink).toHaveAttribute('href', /\/penawaran\/tambah\?request_id=/);
  });
});
