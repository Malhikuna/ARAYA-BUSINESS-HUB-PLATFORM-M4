-- PRD v4.2 (BR-12, K-06): Tambah request_number (PMT-YYYYMM-XXXX) & product_service_id pada service_requests

ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS request_number VARCHAR(30),
  ADD COLUMN IF NOT EXISTS product_service_id UUID;

-- 1. Backfill request_number berformat PMT-YYYYMM-XXXX untuk baris existing
WITH numbered_requests AS (
  SELECT
    id,
    TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYYMM') AS period_str,
    ROW_NUMBER() OVER (
      PARTITION BY TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYYMM')
      ORDER BY created_at, id
    ) AS rn
  FROM public.service_requests
  WHERE request_number IS NULL OR BTRIM(request_number) = ''
)
UPDATE public.service_requests sr
SET request_number = 'PMT-' || numbered_requests.period_str || '-' || LPAD(numbered_requests.rn::TEXT, 4, '0')
FROM numbered_requests
WHERE sr.id = numbered_requests.id;

-- 2. Sinkronkan document_sequences untuk SERVICE_REQUEST per periode agar nomor baru tidak bentrok
INSERT INTO public.document_sequences (document_type, period, last_number, updated_at)
SELECT
  'SERVICE_REQUEST',
  SUBSTRING(request_number FROM '^PMT-([0-9]{6})-[0-9]+$'),
  MAX(SUBSTRING(request_number FROM '^PMT-[0-9]{6}-([0-9]+)$')::BIGINT),
  NOW()
FROM public.service_requests
WHERE request_number ~ '^PMT-[0-9]{6}-[0-9]+$'
GROUP BY SUBSTRING(request_number FROM '^PMT-([0-9]{6})-[0-9]+$')
ON CONFLICT (document_type, period)
DO UPDATE SET
  last_number = GREATEST(public.document_sequences.last_number, EXCLUDED.last_number),
  updated_at = NOW();

-- 3. Backfill product_service_id dari item pertama quotation terkait bila tersedia
UPDATE public.service_requests sr
SET product_service_id = linked.product_service_id
FROM (
  SELECT DISTINCT ON (q.service_request_id)
    q.service_request_id,
    qi.product_service_id
  FROM public.quotations q
  JOIN public.quotation_items qi ON qi.quotation_id = q.id
  WHERE q.service_request_id IS NOT NULL
  ORDER BY q.service_request_id, qi.created_at, qi.id
) linked
WHERE sr.id = linked.service_request_id
  AND sr.product_service_id IS NULL;

-- 4. Tetapkan DEFAULT fallback, NOT NULL, UNIQUE, FK, dan indeks
ALTER TABLE public.service_requests
  ALTER COLUMN request_number SET DEFAULT ('PMT-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMM') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  ALTER COLUMN request_number SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_service_requests_request_number'
  ) THEN
    ALTER TABLE public.service_requests
      ADD CONSTRAINT uq_service_requests_request_number UNIQUE (request_number);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_service_requests_product_service'
  ) THEN
    ALTER TABLE public.service_requests
      ADD CONSTRAINT fk_service_requests_product_service
      FOREIGN KEY (product_service_id)
      REFERENCES public.products_services(id)
      ON DELETE SET NULL
      ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_service_requests_product_service_id
  ON public.service_requests (product_service_id);
