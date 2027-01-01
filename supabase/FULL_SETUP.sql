-- ============================================================================
-- Fantastic 2.0 — COMPLETE ONE-SHOT SUPABASE SETUP (Fresh Project)
-- Includes base schema + migrations 002 through 009 + RLS + RPC + Storage + Realtime
-- Run this ONCE in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'employee', 'buyer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.order_status AS ENUM ('pending', 'approved', 'completed', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.form_option_kind AS ENUM ('platform', 'deal_type', 'manager');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. TABLES

-- Profiles (mirrors auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  role public.user_role NOT NULL DEFAULT 'buyer',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Brands
CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Products
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id, name)
);

-- ASIN Orders (submission limits)
CREATE TABLE IF NOT EXISTS public.asin_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  asin text NOT NULL UNIQUE,
  submission_limit integer NOT NULL CHECK (submission_limit > 0),
  submission_count integer NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
  is_hidden boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Form Options (Platform, Deal Type, Manager)
CREATE TABLE IF NOT EXISTS public.form_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.form_option_kind NOT NULL,
  label text NOT NULL,
  is_hidden boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, label)
);

-- Buyer Orders (Phase 1 + Phase 2 + Paid + Rejected + 90-day Expiry + Deliverables + Order ID)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asin_order_id uuid NOT NULL REFERENCES public.asin_orders(id) ON DELETE RESTRICT,
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  product_ordered_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_wanted_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  platform_id uuid NOT NULL REFERENCES public.form_options(id) ON DELETE RESTRICT,
  deal_type_id uuid NOT NULL REFERENCES public.form_options(id) ON DELETE RESTRICT,
  deliverables text,
  manager_id uuid NOT NULL REFERENCES public.form_options(id) ON DELETE RESTRICT,
  profile_name text NOT NULL,
  order_amount numeric NOT NULL CHECK (order_amount > 0),
  contact_number text NOT NULL,
  order_number text,
  order_link text NOT NULL,
  order_id_screenshot_path text NOT NULL,
  delivered_screenshot_path text,
  live_review_screenshot_path text,
  live_review_link text,
  seller_feedback_screenshot_path text,
  phase2_submitted_at timestamptz,
  status public.order_status NOT NULL DEFAULT 'pending',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  completed_at timestamptz,
  rejected_phase smallint CHECK (rejected_phase IN (1, 2)),
  rejected_at timestamptz,
  rejection_note text,
  is_paid boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  paid_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  phase2_reminder_sent_at timestamptz,
  expiry_backup_reminder_sent_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Staff Activity / Audit Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  actor_name text,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'employee')),
  action text NOT NULL CHECK (
    action IN (
      'approve_phase1',
      'approve_phase2',
      'reject_order',
      'mark_paid',
      'invite_employee',
      'remove_employee'
    )
  ),
  order_id uuid,
  asin text,
  brand_name text,
  product_name text,
  order_amount numeric,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Buyer Event / Webhook Logs
CREATE TABLE IF NOT EXISTS public.buyer_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  buyer_name text,
  buyer_email text,
  event_type text NOT NULL CHECK (
    event_type IN (
      'buyer_registered',
      'order_submitted_phase1',
      'order_submitted_phase2',
      'phase1_approved',
      'phase2_approved',
      'order_paid',
      'order_rejected'
    )
  ),
  order_id uuid,
  asin text,
  brand_name text,
  product_name text,
  order_amount numeric,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. INDEXES
CREATE INDEX IF NOT EXISTS idx_products_brand_id ON public.products (brand_id);
CREATE INDEX IF NOT EXISTS idx_asin_orders_product_id ON public.asin_orders (product_id);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders (buyer_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_asin_order_id ON public.orders (asin_order_id);
CREATE INDEX IF NOT EXISTS idx_orders_status_is_paid ON public.orders (status, is_paid);
CREATE INDEX IF NOT EXISTS idx_orders_expires_at ON public.orders (expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_phase2_reminder ON public.orders (submitted_at) WHERE phase2_submitted_at IS NULL AND phase2_reminder_sent_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_orders_rejected_phase ON public.orders (status, rejected_phase) WHERE rejected_phase IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_number_unique ON public.orders (lower(btrim(order_number))) WHERE order_number IS NOT NULL AND btrim(order_number) <> '';
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor_created ON public.activity_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_buyer_logs_created_at ON public.buyer_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_buyer_logs_event_type ON public.buyer_logs (event_type, created_at DESC);

-- 4. HELPER FUNCTIONS & TRIGGERS

-- Auto-create profile row when a new auth.users row is inserted
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'buyer'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Role helpers
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role::text IN ('admin', 'employee')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role::text = 'admin'
  );
$$;

-- Enforce irreversible is_paid = true and auto-set 90-day expires_at on completion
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

DROP TRIGGER IF EXISTS trg_enforce_order_paid_and_expiry ON public.orders;
CREATE TRIGGER trg_enforce_order_paid_and_expiry
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_paid_and_expiry();

-- Free up ASIN slot automatically when an order is rejected
CREATE OR REPLACE FUNCTION public.handle_order_rejection_slot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status::text = 'rejected' AND OLD.status::text IS DISTINCT FROM 'rejected' THEN
    UPDATE public.asin_orders
    SET submission_count = GREATEST(submission_count - 1, 0)
    WHERE id = NEW.asin_order_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_order_rejection_slot ON public.orders;
CREATE TRIGGER trg_handle_order_rejection_slot
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_order_rejection_slot();

-- Atomic Phase 1 Order Submission RPC
CREATE OR REPLACE FUNCTION public.submit_phase1_order(
  p_asin_order_id uuid,
  p_brand_id uuid,
  p_product_ordered_id uuid,
  p_product_wanted_id uuid,
  p_platform_id uuid,
  p_deal_type_id uuid,
  p_manager_id uuid,
  p_profile_name text,
  p_order_amount numeric,
  p_contact_number text,
  p_order_link text,
  p_screenshot_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_asin record;
  v_order_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  END IF;

  IF p_order_amount IS NULL OR p_order_amount <= 0
     OR coalesce(trim(p_profile_name), '') = ''
     OR coalesce(trim(p_contact_number), '') = ''
     OR coalesce(trim(p_order_link), '') = ''
     OR coalesce(trim(p_screenshot_path), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_input');
  END IF;

  -- Lock ASIN order row to prevent race conditions on submission_limit
  SELECT * INTO v_asin
  FROM public.asin_orders
  WHERE id = p_asin_order_id AND is_hidden = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_selection');
  END IF;

  -- Prevent duplicate active submission by same buyer on same ASIN
  IF EXISTS (
    SELECT 1 FROM public.orders
    WHERE buyer_id = v_uid
      AND asin_order_id = p_asin_order_id
      AND status::text <> 'rejected'
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_submitted');
  END IF;

  IF v_asin.submission_count >= v_asin.submission_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'limit_reached');
  END IF;

  INSERT INTO public.orders (
    buyer_id,
    asin_order_id,
    brand_id,
    product_ordered_id,
    product_wanted_id,
    platform_id,
    deal_type_id,
    manager_id,
    profile_name,
    order_amount,
    contact_number,
    order_link,
    order_id_screenshot_path,
    status
  ) VALUES (
    v_uid,
    p_asin_order_id,
    p_brand_id,
    p_product_ordered_id,
    p_product_wanted_id,
    p_platform_id,
    p_deal_type_id,
    p_manager_id,
    trim(p_profile_name),
    p_order_amount,
    trim(p_contact_number),
    trim(p_order_link),
    trim(p_screenshot_path),
    'pending'
  )
  RETURNING id INTO v_order_id;

  UPDATE public.asin_orders
  SET submission_count = submission_count + 1
  WHERE id = p_asin_order_id;

  RETURN jsonb_build_object('ok', true, 'order_id', v_order_id);
END;
$$;

-- 5. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asin_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Brands
DROP POLICY IF EXISTS "Authenticated can view visible brands" ON public.brands;
CREATE POLICY "Authenticated can view visible brands"
  ON public.brands FOR SELECT TO authenticated
  USING (is_hidden = false OR public.is_staff());

DROP POLICY IF EXISTS "Staff full access to brands" ON public.brands;
CREATE POLICY "Staff full access to brands"
  ON public.brands FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Products
DROP POLICY IF EXISTS "Authenticated can view visible products" ON public.products;
CREATE POLICY "Authenticated can view visible products"
  ON public.products FOR SELECT TO authenticated
  USING (is_hidden = false OR public.is_staff());

DROP POLICY IF EXISTS "Staff full access to products" ON public.products;
CREATE POLICY "Staff full access to products"
  ON public.products FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- ASIN Orders
DROP POLICY IF EXISTS "Authenticated can view visible asin_orders" ON public.asin_orders;
CREATE POLICY "Authenticated can view visible asin_orders"
  ON public.asin_orders FOR SELECT TO authenticated
  USING (is_hidden = false OR public.is_staff());

DROP POLICY IF EXISTS "Staff full access to asin_orders" ON public.asin_orders;
CREATE POLICY "Staff full access to asin_orders"
  ON public.asin_orders FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Form Options
DROP POLICY IF EXISTS "Authenticated can view visible form_options" ON public.form_options;
CREATE POLICY "Authenticated can view visible form_options"
  ON public.form_options FOR SELECT TO authenticated
  USING (is_hidden = false OR public.is_staff());

DROP POLICY IF EXISTS "Staff full access to form_options" ON public.form_options;
CREATE POLICY "Staff full access to form_options"
  ON public.form_options FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Orders
DROP POLICY IF EXISTS "Buyers can view own orders" ON public.orders;
CREATE POLICY "Buyers can view own orders"
  ON public.orders FOR SELECT TO authenticated
  USING (buyer_id = auth.uid());

DROP POLICY IF EXISTS "Buyers can update own approved orders for Phase 2" ON public.orders;
CREATE POLICY "Buyers can update own approved orders for Phase 2"
  ON public.orders FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid() AND status = 'approved')
  WITH CHECK (buyer_id = auth.uid() AND status = 'approved');

DROP POLICY IF EXISTS "Staff full access to orders" ON public.orders;
CREATE POLICY "Staff full access to orders"
  ON public.orders FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Activity Logs
DROP POLICY IF EXISTS "Staff can insert own activity logs" ON public.activity_logs;
CREATE POLICY "Staff can insert own activity logs"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_staff() AND actor_id = auth.uid());

DROP POLICY IF EXISTS "Admins can view all activity logs" ON public.activity_logs;
CREATE POLICY "Admins can view all activity logs"
  ON public.activity_logs FOR SELECT TO authenticated
  USING (public.is_admin());

-- Buyer Logs
DROP POLICY IF EXISTS "Buyers and staff can insert buyer logs" ON public.buyer_logs;
CREATE POLICY "Buyers and staff can insert buyer logs"
  ON public.buyer_logs FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS "Admins can view all buyer logs" ON public.buyer_logs;
CREATE POLICY "Admins can view all buyer logs"
  ON public.buyer_logs FOR SELECT TO authenticated
  USING (public.is_admin());

-- 6. STORAGE BUCKET (order-screenshots)
INSERT INTO storage.buckets (id, name, public)
VALUES ('order-screenshots', 'order-screenshots', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Buyers can upload own order screenshots" ON storage.objects;
CREATE POLICY "Buyers can upload own order screenshots"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'order-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Buyers can view own order screenshots" ON storage.objects;
CREATE POLICY "Buyers can view own order screenshots"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'order-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Staff can view order screenshots" ON storage.objects;
CREATE POLICY "Staff can view order screenshots"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'order-screenshots' AND public.is_staff());

DROP POLICY IF EXISTS "Staff can delete order screenshots" ON storage.objects;
CREATE POLICY "Staff can delete order screenshots"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'order-screenshots' AND public.is_staff());

-- 7. DEFAULT STARTER DROPDOWN OPTIONS (Safe to edit/delete in Form Data Editor)
INSERT INTO public.form_options (kind, label, sort_order) VALUES
  ('platform', 'Amazon', 1),
  ('platform', 'Flipkart', 2),
  ('deal_type', 'Full Refund', 1),
  ('deal_type', 'Partial Refund', 2),
  ('deal_type', 'Rating Only', 3)
ON CONFLICT (kind, label) DO NOTHING;

-- 8. REALTIME SYNC
ALTER TABLE public.orders REPLICA IDENTITY FULL;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'orders',
    'asin_orders',
    'brands',
    'products',
    'form_options',
    'profiles',
    'activity_logs',
    'buyer_logs'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) AND NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
