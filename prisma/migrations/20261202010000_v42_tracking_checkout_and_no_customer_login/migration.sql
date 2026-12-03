-- Batch 5 (PRD v4.2): Customer tanpa login (hapus user_id), kode lacak 8 digit, Midtrans checkout & webhook, dan status penawaran/order ketat

-- 1. Hapus relasi akun login Customer (Customer tidak memiliki akun/login di M4)
DROP INDEX IF EXISTS public.idx_customers_user_id;
ALTER TABLE public.customers DROP COLUMN IF EXISTS user_id;

DROP INDEX IF EXISTS public.idx_service_requests_customer_user_id;
ALTER TABLE public.service_requests DROP COLUMN IF EXISTS customer_user_id;
ALTER TABLE public.service_requests ALTER COLUMN customer_email DROP NOT NULL;

-- 2. Normalisasi status penawaran dan ketatkan constraint ke 3 status resmi (draf, terkirim, disetujui)
UPDATE public.quotations SET status = 'draf' WHERE UPPER(status) = 'DRAFT';
UPDATE public.quotations SET status = 'disetujui' WHERE UPPER(status) = 'APPROVED';
UPDATE public.quotations SET status = 'terkirim' WHERE UPPER(status) IN ('PENDING_APPROVAL', 'REJECTED', 'DITOLAK');
UPDATE public.quotations SET status = 'draf' WHERE status NOT IN ('draf', 'terkirim', 'disetujui');

ALTER TABLE public.quotations DROP CONSTRAINT IF EXISTS quotations_status_check;
ALTER TABLE public.quotations
  ADD CONSTRAINT quotations_status_check
  CHECK (status IN ('draf', 'terkirim', 'disetujui'));

-- 3. Tambahkan kolom tracking_code (8 digit unik), Midtrans, shipping_address, dan sent_at pada invoices
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(8);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS midtrans_order_id VARCHAR(100);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS midtrans_payment_url TEXT;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS shipping_address TEXT;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ(6);

WITH numbered_invoices AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS rn
  FROM public.invoices
  WHERE tracking_code IS NULL OR BTRIM(tracking_code) = ''
)
UPDATE public.invoices inv
SET tracking_code = LPAD((48290000 + numbered_invoices.rn)::TEXT, 8, '0')
FROM numbered_invoices
WHERE inv.id = numbered_invoices.id;

ALTER TABLE public.invoices ALTER COLUMN tracking_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_invoices_tracking_code'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT uq_invoices_tracking_code UNIQUE (tracking_code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_invoices_midtrans_order_id ON public.invoices (midtrans_order_id);

-- 4. Tambahkan shipping_address dan ketatkan status order ke ('baru', 'diproses', 'selesai')
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address TEXT;

UPDATE public.orders
SET status = 'baru'
WHERE status NOT IN ('baru', 'diproses', 'selesai');

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('baru', 'diproses', 'selesai'));
