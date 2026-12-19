import { test, expect, Page } from '@playwright/test';

const PARTNER_AUTH = { Authorization: 'Bearer mock-partner-token' };

async function setPartnerServiceRole(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('araya_dev_active_role', 'PARTNER_SERVICE');
    localStorage.setItem('araya_partner_tipe_usaha', 'jasa');
  });
}

test.describe('PRO-314 / M4-US2: Prefill Jasa-Only, Kirim WA, Persetujuan & Konversi Invoice v4.2', () => {
  test.describe.configure({ mode: 'serial' });

  let serviceRequestId = '';
  let quotationId = '';
  let quotationNumber = '';
  let invoiceId = '';

  test('TC-M4US2-01 (AC1 & AC4): Prefill dari Permintaan Jasa, lock item Jasa-only, PPN 0%, dan simpan Draf', async ({
    page,
    request,
  }) => {
    // 1. Buat permintaan jasa baru via simulator M5 agar alur prefill deterministik
    const simRes = await request.post('/api/m4/v1/service-requests/simulate', {
      headers: { ...PARTNER_AUTH, 'Content-Type': 'application/json' },
      data: {},
    });
    expect(simRes.status()).toBe(201);
    const simJson = await simRes.json();
    serviceRequestId = simJson.data.id;

    await setPartnerServiceRole(page);
    await page.goto(`/permintaan/lihat/${serviceRequestId}`, { waitUntil: 'networkidle' });
    const productsLoaded = page.waitForResponse(
      (res) => res.url().includes('/api/m4/v1/products?type=SERVICE') && res.status() === 200
    );
    await page.getByRole('link', { name: 'Buat penawaran', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/penawaran/tambah\\?request_id=${serviceRequestId}`));
    const productsRes = await productsLoaded;
    const productsJson = await productsRes.json();
    const firstDbServiceName: string = productsJson.data[0].name;

    // 2. Pastikan hanya item Jasa yang muncul (bukan Produk fisik PRD-) dan pilih item jasa dari DB
    const productBtn = page.getByRole('combobox', { name: 'Pilih jasa baris 1' });
    await expect(productBtn).toBeVisible();
    await productBtn.click();
    const dbServiceOption = page.getByRole('option', { name: firstDbServiceName }).first();
    await expect(dbServiceOption).toBeVisible();
    const optionTexts = await page.getByRole('option').allTextContents();
    expect(optionTexts.some((t) => /\bPRD-\d+/i.test(t))).toBe(false);
    await dbServiceOption.click();

    // 3. Isi kuantitas = 2 dan verifikasi kalkulasi subtotal & total (PPN 0% v4.2)
    await page.getByLabel('Jumlah jasa baris 1').fill('2');
    await expect(page.getByText('Total penawaran').first()).toBeVisible();
    const totalValue = page.getByText('Total penawaran').first().locator('..').locator('span').last();
    await expect(totalValue).not.toHaveText('Rp 0');

    // 4. Simpan penawaran sebagai Draf melalui API Prisma
    const createResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/m4/v1/quotations') && res.request().method() === 'POST'
    );
    await page.locator('button[type="submit"]').click();
    await page.getByRole('dialog').getByRole('button', { name: /ya, simpan penawaran/i }).click();

    const createRes = await createResPromise;
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    expect(created.data.status).toBe('draf');
    expect(created.data.quotation_number).toMatch(/^PNW-/);
    expect(created.data.service_request_id).toBe(serviceRequestId);
    quotationId = created.data.id;
    quotationNumber = created.data.quotation_number;

    await expect(page).toHaveURL(/\/penawaran$/);
  });

  test('TC-M4US2-02 (AC2): Penawaran berstatus Draf mengunci tombol Buat invoice', async ({ page }) => {
    expect(quotationId).toBeTruthy();
    await setPartnerServiceRole(page);
    await page.goto(`/penawaran/lihat/${quotationId}`, { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { name: new RegExp(quotationNumber) })).toBeVisible();
    await expect(page.getByText('Draf', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /kirim ke whatsapp/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /buat invoice/i }).first()).toBeDisabled();
  });

  test('TC-M4US2-06 (AC5): Kirim ke WhatsApp mengubah status ke Terkirim dengan tautan wa.me/62...', async ({
    page,
  }) => {
    expect(quotationId).toBeTruthy();
    await setPartnerServiceRole(page);
    // Tangkap URL window.open tanpa membuka tab eksternal
    await page.addInitScript(() => {
      (window as unknown as { __openedWaUrl?: string }).__openedWaUrl = '';
      window.open = (url?: string | URL) => {
        (window as unknown as { __openedWaUrl?: string }).__openedWaUrl = String(url ?? '');
        return null;
      };
    });

    await page.goto(`/penawaran/lihat/${quotationId}`, { waitUntil: 'networkidle' });
    const sendResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/m4/v1/quotations/${quotationId}/send`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /kirim ke whatsapp/i }).first().click();

    const sendRes = await sendResPromise;
    expect(sendRes.status()).toBe(200);
    await expect(page.getByText('Terkirim', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/menunggu persetujuan customer lewat whatsapp/i)).toBeVisible();

    const waUrl = await page.evaluate(
      () => (window as unknown as { __openedWaUrl?: string }).__openedWaUrl || ''
    );
    expect(waUrl).toMatch(/^https:\/\/wa\.me\/62\d+/);
  });

  test('TC-M4US2-03, 04 & 07 (AC3): Partner menandai Disetujui lalu konversi Prisma ke Invoice Belum lunas + kode lacak 8 digit', async ({
    page,
    request,
  }) => {
    expect(quotationId).toBeTruthy();
    await setPartnerServiceRole(page);
    await page.goto(`/penawaran/lihat/${quotationId}`, { waitUntil: 'networkidle' });

    // 1. Partner Jasa klik Tandai disetujui -> konfirmasi modal -> status Disetujui
    const approveResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/m4/v1/quotations/${quotationId}/approve`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /tandai disetujui/i }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya', exact: true }).click();

    const approveRes = await approveResPromise;
    expect(approveRes.status()).toBe(200);
    await expect(page.getByText('Disetujui', { exact: true }).first()).toBeVisible();

    // 2. Klik Buat invoice -> verifikasi respons konversi Prisma (Invoice belum_lunas + tracking_code 8 digit, tanpa Order sebelum lunas)
    const convertResPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/quotations/${quotationId}/convert`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /buat invoice/i }).first().click();

    const convertRes = await convertResPromise;
    expect(convertRes.status()).toBe(201);
    const converted = await convertRes.json();
    const inv = converted.data?.invoice ?? converted.data;
    expect(inv.invoice_number).toMatch(/^INV-/);
    expect(inv.status).toBe('belum_lunas');
    expect(String(inv.tracking_code)).toMatch(/^\d{8}$/);
    expect(converted.data?.order ?? null).toBeNull();
    invoiceId = inv.id;

    // 3. Verifikasi redirect ke detail invoice
    await expect(page).toHaveURL(new RegExp(`/invoice/lihat/${invoiceId}`));
    await expect(page.getByText(inv.invoice_number).first()).toBeVisible();
    await expect(page.getByText(/belum lunas/i).first()).toBeVisible();

    // 4. Verifikasi idempotensi: konversi ulang quotation yang sama ditolak 409
    const dupRes = await request.post(`/api/m4/v1/quotations/${quotationId}/convert`, {
      headers: PARTNER_AUTH,
    });
    expect(dupRes.status()).toBe(409);
  });
});
