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

-- 3. Tambahkan kolom tracking_code (8 digit acak unik), shipping_address, dan sent_at pada invoices
-- (Sesi Midtrans 1:N dikelola di tabel public.payments dari PRO-56 / PR #96, tanpa kolom duplikat di invoices)
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(8);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS shipping_address TEXT;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ(6);

DO $$
DECLARE
  inv_rec RECORD;
  candidate TEXT;
BEGIN
  FOR inv_rec IN
    SELECT id FROM public.invoices
    WHERE tracking_code IS NULL OR BTRIM(tracking_code) = ''
  LOOP
    LOOP
      candidate := LPAD(FLOOR(RANDOM() * 100000000)::INT::TEXT, 8, '0');
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.invoices WHERE tracking_code = candidate
      );
    END LOOP;
    UPDATE public.invoices SET tracking_code = candidate WHERE id = inv_rec.id;
  END LOOP;
END $$;

ALTER TABLE public.invoices ALTER COLUMN tracking_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_invoices_tracking_code'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT uq_invoices_tracking_code UNIQUE (tracking_code);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_invoices_tracking_code'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT ck_invoices_tracking_code CHECK (tracking_code ~ '^[0-9]{8}$');
  END IF;
END $$;

-- 4. Tambahkan shipping_address dan seragamkan status order DB ke uppercase ('NEW', 'PROCESSING', 'COMPLETED') sesuai PRD v4.2
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address TEXT;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS ck_orders_status;

UPDATE public.orders
SET status = CASE LOWER(status)
  WHEN 'baru' THEN 'NEW'
  WHEN 'diproses' THEN 'PROCESSING'
  WHEN 'selesai' THEN 'COMPLETED'
  WHEN 'new' THEN 'NEW'
  WHEN 'processing' THEN 'PROCESSING'
  WHEN 'completed' THEN 'COMPLETED'
  ELSE 'NEW'
END;

ALTER TABLE public.orders
  ALTER COLUMN status SET DEFAULT 'NEW',
  ADD CONSTRAINT ck_orders_status CHECK (status IN ('NEW', 'PROCESSING', 'COMPLETED'));
