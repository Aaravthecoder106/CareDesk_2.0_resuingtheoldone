-- =============================================================================
-- 0012 — Hybrid Billing (Dodo Payments + Razorpay), Usage Quotas & Affiliates
-- Safe against live schema: public.users.id is TEXT, RLS uses clerk_user_id().
-- =============================================================================

-- 1. Extend public.users with billing, timezone, and attribution columns
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'free'
    CHECK (plan_tier IN ('free', 'pro', 'max')),
  ADD COLUMN IF NOT EXISTS referred_by text,
  ADD COLUMN IF NOT EXISTS caregiver_timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS billing_country text,
  ADD COLUMN IF NOT EXISTS dodo_customer_id text,
  ADD COLUMN IF NOT EXISTS razorpay_customer_id text;

CREATE INDEX IF NOT EXISTS users_referred_by_idx
  ON public.users (referred_by)
  WHERE referred_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_dodo_customer_idx
  ON public.users (dodo_customer_id)
  WHERE dodo_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS users_razorpay_customer_idx
  ON public.users (razorpay_customer_id)
  WHERE razorpay_customer_id IS NOT NULL;

-- Prevent authenticated/anon clients from self-upgrading plan_tier or forging billing/referral IDs.
-- Only service_role (webhooks / verified checkout APIs) or DB admins may mutate these columns.
CREATE OR REPLACE FUNCTION public.tg_protect_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') IN ('authenticated', 'anon') THEN
    IF NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
       OR NEW.referred_by IS DISTINCT FROM OLD.referred_by
       OR NEW.dodo_customer_id IS DISTINCT FROM OLD.dodo_customer_id
       OR NEW.razorpay_customer_id IS DISTINCT FROM OLD.razorpay_customer_id THEN
      RAISE EXCEPTION 'Billing and referral columns are server-managed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.tg_protect_billing_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tg_users_protect_billing ON public.users;
CREATE TRIGGER tg_users_protect_billing
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_protect_billing_columns();

-- 2. Subscriptions (unified source of truth for Dodo Payments & Razorpay)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  text UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gateway                  text CHECK (gateway IN ('dodo_payments', 'razorpay')),
  plan_tier                text NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro', 'max')),
  "interval"               text CHECK ("interval" IN ('monthly', 'yearly')),
  currency                 text CHECK (currency IN ('USD', 'INR')),
  status                   text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'trialing', 'past_due', 'canceled', 'halted', 'on_hold')),
  external_subscription_id text,
  external_order_id        text,
  external_payment_id      text,
  current_period_start     timestamptz,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean NOT NULL DEFAULT false,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscriptions_status_idx ON public.subscriptions (status);
CREATE INDEX IF NOT EXISTS subscriptions_ext_sub_idx
  ON public.subscriptions (external_subscription_id)
  WHERE external_subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscriptions_ext_order_idx
  ON public.subscriptions (external_order_id)
  WHERE external_order_id IS NOT NULL;

REVOKE ALL ON public.subscriptions FROM PUBLIC, anon;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subscriptions read own" ON public.subscriptions;
CREATE POLICY "subscriptions read own" ON public.subscriptions
  FOR SELECT TO authenticated
  USING ((SELECT public.clerk_user_id()) = user_id);

-- 3. Razorpay orders (server-side order lock & amount truth)
CREATE TABLE IF NOT EXISTS public.razorpay_orders (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     text UNIQUE NOT NULL,
  user_id      text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_tier    text NOT NULL CHECK (plan_tier IN ('pro', 'max')),
  "interval"   text NOT NULL CHECK ("interval" IN ('monthly', 'yearly')),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  currency     text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status       text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'completed', 'failed', 'refunded')),
  payment_id   text,
  completed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS razorpay_orders_user_idx ON public.razorpay_orders (user_id);
CREATE INDEX IF NOT EXISTS razorpay_orders_status_idx ON public.razorpay_orders (status);

REVOKE ALL ON public.razorpay_orders FROM PUBLIC, anon;
GRANT SELECT ON public.razorpay_orders TO authenticated;
GRANT ALL ON public.razorpay_orders TO service_role;

ALTER TABLE public.razorpay_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "razorpay orders read own" ON public.razorpay_orders;
CREATE POLICY "razorpay orders read own" ON public.razorpay_orders
  FOR SELECT TO authenticated
  USING ((SELECT public.clerk_user_id()) = user_id);

-- 4. Webhook idempotency lock (strictly server service_role only)
CREATE TABLE IF NOT EXISTS public.processed_webhooks (
  event_id     text PRIMARY KEY,
  gateway      text NOT NULL CHECK (gateway IN ('dodo_payments', 'razorpay')),
  event_type   text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.processed_webhooks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.processed_webhooks TO service_role;

ALTER TABLE public.processed_webhooks ENABLE ROW LEVEL SECURITY;

-- 5. Usage counters (lifetime for Starter free tier, 'YYYY-MM' for Pro/Max)
CREATE TABLE IF NOT EXISTS public.usage_counters (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  period_key        text NOT NULL, -- 'lifetime' or 'YYYY-MM'
  scans_used        integer NOT NULL DEFAULT 0 CHECK (scans_used >= 0),
  ai_questions_used integer NOT NULL DEFAULT 0 CHECK (ai_questions_used >= 0),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, period_key)
);

CREATE INDEX IF NOT EXISTS usage_counters_user_period_idx
  ON public.usage_counters (user_id, period_key);

REVOKE ALL ON public.usage_counters FROM PUBLIC, anon;
GRANT SELECT ON public.usage_counters TO authenticated;
GRANT ALL ON public.usage_counters TO service_role;

ALTER TABLE public.usage_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "usage counters read own" ON public.usage_counters;
CREATE POLICY "usage counters read own" ON public.usage_counters
  FOR SELECT TO authenticated
  USING ((SELECT public.clerk_user_id()) = user_id);

-- 6. Affiliate ledger (25% creator commissions — strictly server service_role only)
CREATE TABLE IF NOT EXISTS public.affiliate_ledger (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_slug      text NOT NULL,
  referred_user_id  text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gateway           text NOT NULL CHECK (gateway IN ('dodo_payments', 'razorpay')),
  event_id          text UNIQUE NOT NULL,
  gross_amount      numeric(12, 2) NOT NULL CHECK (gross_amount >= 0),
  commission_amount numeric(12, 2) NOT NULL CHECK (commission_amount >= 0),
  currency          text NOT NULL CHECK (currency IN ('USD', 'INR')),
  status            text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'paid', 'reversed')),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_ledger_creator_idx
  ON public.affiliate_ledger (creator_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS affiliate_ledger_user_idx
  ON public.affiliate_ledger (referred_user_id);

REVOKE ALL ON public.affiliate_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.affiliate_ledger TO service_role;

ALTER TABLE public.affiliate_ledger ENABLE ROW LEVEL SECURITY;

-- 7. Atomic quota increment helper (service_role only)
CREATE OR REPLACE FUNCTION public.increment_usage_counter(
  p_user_id text,
  p_period_key text,
  p_kind text,
  p_limit integer
)
RETURNS TABLE (allowed boolean, current_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_scans integer;
  v_ai integer;
BEGIN
  INSERT INTO public.usage_counters (user_id, period_key, scans_used, ai_questions_used)
  VALUES (p_user_id, p_period_key, 0, 0)
  ON CONFLICT (user_id, period_key) DO NOTHING;

  SELECT scans_used, ai_questions_used
    INTO v_scans, v_ai
  FROM public.usage_counters
  WHERE user_id = p_user_id AND period_key = p_period_key
  FOR UPDATE;

  IF p_kind = 'scan' THEN
    IF p_limit >= 0 AND v_scans >= p_limit THEN
      RETURN QUERY SELECT false, v_scans;
      RETURN;
    END IF;
    UPDATE public.usage_counters
       SET scans_used = scans_used + 1, updated_at = now()
     WHERE user_id = p_user_id AND period_key = p_period_key
     RETURNING scans_used INTO v_scans;
    RETURN QUERY SELECT true, v_scans;
  ELSIF p_kind = 'ai' THEN
    IF p_limit >= 0 AND v_ai >= p_limit THEN
      RETURN QUERY SELECT false, v_ai;
      RETURN;
    END IF;
    UPDATE public.usage_counters
       SET ai_questions_used = ai_questions_used + 1, updated_at = now()
     WHERE user_id = p_user_id AND period_key = p_period_key
     RETURNING ai_questions_used INTO v_ai;
    RETURN QUERY SELECT true, v_ai;
  ELSE
    RAISE EXCEPTION 'Invalid usage kind: %', p_kind;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_usage_counter(text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_usage_counter(text, text, text, integer) TO service_role;
