-- ============================================================
-- Migration v4.2 (Batch 2): Pelanggan per Partner, Email Opsional & Unik (partner_id, phone)
-- ============================================================

-- 1. Pastikan partner_profiles seeder default tersedia sebelum backfill FK
INSERT INTO public.partner_profiles (partner_id, user_id, tipe_usaha, is_verified)
VALUES
  ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'jasa', true),
  ('00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'produk', true)
ON CONFLICT (partner_id) DO NOTHING;

-- 2. Tambah kolom partner_id pada customers & backfill data existing
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS partner_id uuid;

UPDATE public.customers
SET partner_id = '00000000-0000-0000-0000-000000000001'::uuid
WHERE partner_id IS NULL;

ALTER TABLE public.customers
  ALTER COLUMN partner_id SET DEFAULT '00000000-0000-0000-0000-000000000001'::uuid,
  ALTER COLUMN partner_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_customers_partner'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT fk_customers_partner
      FOREIGN KEY (partner_id) REFERENCES public.partner_profiles(partner_id)
      ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_customers_partner_id ON public.customers (partner_id);

-- 3. Email pelanggan bersifat opsional (boleh NULL dan tidak harus unik)
ALTER TABLE public.customers
  ALTER COLUMN email DROP NOT NULL;

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_email_key;
DROP INDEX IF EXISTS public.customers_email_key;

-- 4. Anti-duplikasi berdasarkan (partner_id, phone), bukan phone global
ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_phone_key;
DROP INDEX IF EXISTS public.customers_phone_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_customers_partner_phone'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT uq_customers_partner_phone UNIQUE (partner_id, phone);
  END IF;
END $$;
