-- =============================================================================
-- 0013 — Accuracy Confirm Gate + Gentle Timezone-Aware Check-In Preferences
-- =============================================================================

-- 1. Human-in-the-loop confirmation gate on reports (no silent panic alerts)
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS confirmation_status text NOT NULL DEFAULT 'pending_confirmation'
    CHECK (confirmation_status IN ('pending_confirmation', 'confirmed', 'corrected', 'rejected')),
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_by text,
  ADD COLUMN IF NOT EXISTS ai_confidence numeric(4,3)
    CHECK (ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)),
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS reports_confirmation_status_idx
  ON public.reports (patient_id, confirmation_status);

-- 2. Per-reading confidence & confirmation state on lab_results
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS ai_confidence numeric(4,3)
    CHECK (ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)),
  ADD COLUMN IF NOT EXISTS confirmation_status text NOT NULL DEFAULT 'pending_confirmation'
    CHECK (confirmation_status IN ('pending_confirmation', 'confirmed', 'corrected', 'rejected'));

CREATE INDEX IF NOT EXISTS lab_results_confirmation_idx
  ON public.lab_results (patient_id, confirmation_status);

-- 3. Gentle, anti-fatigue, timezone-aware check-in preferences (retention)
CREATE TABLE IF NOT EXISTS public.checkin_preferences (
  user_id          text PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  enabled          boolean NOT NULL DEFAULT true,
  cadence          text NOT NULL DEFAULT 'daily'
    CHECK (cadence IN ('daily', 'three_per_week', 'weekly')),
  preferred_hour   integer NOT NULL DEFAULT 8 CHECK (preferred_hour BETWEEN 7 AND 21),
  preferred_minute integer NOT NULL DEFAULT 30 CHECK (preferred_minute IN (0, 30)),
  quiet_start_hour integer NOT NULL DEFAULT 21 CHECK (quiet_start_hour BETWEEN 18 AND 23),
  quiet_end_hour   integer NOT NULL DEFAULT 8 CHECK (quiet_end_hour BETWEEN 5 AND 10),
  paused_until     timestamptz,
  last_logged_at   timestamptz,
  channel          text NOT NULL DEFAULT 'email'
    CHECK (channel IN ('email', 'in_app', 'whatsapp')),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.checkin_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.checkin_preferences TO authenticated;
GRANT ALL ON public.checkin_preferences TO service_role;

ALTER TABLE public.checkin_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "checkin prefs read own" ON public.checkin_preferences;
CREATE POLICY "checkin prefs read own" ON public.checkin_preferences
  FOR SELECT TO authenticated
  USING ((SELECT public.clerk_user_id()) = user_id);

DROP POLICY IF EXISTS "checkin prefs upsert own" ON public.checkin_preferences;
CREATE POLICY "checkin prefs upsert own" ON public.checkin_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.clerk_user_id()) = user_id);

DROP POLICY IF EXISTS "checkin prefs update own" ON public.checkin_preferences;
CREATE POLICY "checkin prefs update own" ON public.checkin_preferences
  FOR UPDATE TO authenticated
  USING ((SELECT public.clerk_user_id()) = user_id)
  WITH CHECK ((SELECT public.clerk_user_id()) = user_id);

DROP TRIGGER IF EXISTS tg_checkin_preferences_updated ON public.checkin_preferences;
CREATE TRIGGER tg_checkin_preferences_updated
  BEFORE UPDATE ON public.checkin_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_set_updated_at();
