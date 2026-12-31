-- ============================================================================
-- Fantastic 2.0 — 6-Month Retention + 7-Day Backup Reminder Migration
-- 1. Updates completed-order retention window to 6 months (180 days)
-- 2. Adds expiry_backup_reminder_sent_at to track the 7-day advance reminder
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS expiry_backup_reminder_sent_at timestamptz;

-- Update existing completed orders to 6-month (180-day) window
UPDATE public.orders
SET expires_at = COALESCE(completed_at, submitted_at, now()) + interval '6 months'
WHERE status = 'completed';

CREATE INDEX IF NOT EXISTS idx_orders_expiry_backup_reminder
  ON public.orders (expires_at)
  WHERE expires_at IS NOT NULL AND expiry_backup_reminder_sent_at IS NULL;

-- Update trigger to set 6-month window on completion
CREATE OR REPLACE FUNCTION public.enforce_order_paid_and_expiry()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_paid = true AND NEW.is_paid = false THEN
    RAISE EXCEPTION 'Paid status cannot be reverted once marked as paid.';
  END IF;

  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed') AND NEW.expires_at IS NULL THEN
    NEW.expires_at := COALESCE(NEW.completed_at, now()) + interval '6 months';
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
