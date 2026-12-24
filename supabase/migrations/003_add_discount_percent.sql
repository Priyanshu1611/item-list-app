-- Applied to production 2026-04-25 (recorded here so the repo matches the database).
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0
  CONSTRAINT discount_percent_range CHECK (discount_percent >= 0 AND discount_percent <= 100);

DROP VIEW IF EXISTS public.items_staff_view;
CREATE VIEW public.items_staff_view AS
  SELECT
    id, business_id, name, category,
    selling_price, discount_percent,
    image_path, created_at, updated_at
  FROM public.items;
