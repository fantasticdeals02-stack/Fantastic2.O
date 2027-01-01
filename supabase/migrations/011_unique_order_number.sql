-- ============================================================================
-- Fantastic 2.0 — Globally Unique Buyer Order ID (order_number)
-- Ensures no two orders (across any buyer or form) can share the same Order ID
-- (case-insensitive, trimmed).
-- ============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_number_unique
  ON public.orders (lower(btrim(order_number)))
  WHERE order_number IS NOT NULL AND btrim(order_number) <> '';

NOTIFY pgrst, 'reload schema';
