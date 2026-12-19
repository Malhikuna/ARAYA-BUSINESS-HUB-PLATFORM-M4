-- PRD v4.2 Bab 5.1 #7 & Skrip 5.1 langkah 1b: tambah kolom nama_usaha pada partner_profiles
ALTER TABLE public.partner_profiles
  ADD COLUMN IF NOT EXISTS nama_usaha VARCHAR(150);

UPDATE public.partner_profiles
SET nama_usaha = CASE partner_id
  WHEN '00000000-0000-0000-0000-000000000001'::uuid THEN 'Studio Kreasi Mandiri'
  WHEN '00000000-0000-0000-0000-000000000002'::uuid THEN 'Mitra Retail Nusantara'
  WHEN '00000000-0000-0000-0000-000000000003'::uuid THEN 'Toko Menunggu Verifikasi'
  ELSE COALESCE(nama_usaha, 'Partner Araya')
END
WHERE nama_usaha IS NULL;
