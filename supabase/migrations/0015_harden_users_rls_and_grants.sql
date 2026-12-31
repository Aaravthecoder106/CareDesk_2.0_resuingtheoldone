-- =============================================================================
-- 0015 — Harden public.users Privilege Escalation, Table Grants & RLS Scope
-- Fixes bypass where PostgREST v2 sets `request.jwt.claims` (JSON) instead of
-- deprecated `request.jwt.claim.role`, protects `role`/`id`/`email`/`billing_country`
-- on both INSERT and UPDATE, and locks down least-privilege grants across public schema.
-- =============================================================================

-- 1. Replace billing/role protection trigger with SECURITY INVOKER checking all role signals
CREATE OR REPLACE FUNCTION public.tg_protect_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_jwt_role text := '';
  v_is_client boolean := false;
BEGIN
  BEGIN
    v_jwt_role := COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '');
  EXCEPTION WHEN OTHERS THEN
    v_jwt_role := '';
  END;

  v_is_client :=
    current_user IN ('authenticated', 'anon')
    OR COALESCE(current_setting('role', true), '') IN ('authenticated', 'anon')
    OR v_jwt_role IN ('authenticated', 'anon');

  IF v_is_client THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role IS DISTINCT FROM 'patient'::public.user_role
         AND NEW.role IS DISTINCT FROM 'caregiver'::public.user_role THEN
        RAISE EXCEPTION 'Only server may assign elevated roles';
      END IF;
      IF NEW.plan_tier IS DISTINCT FROM 'free'
         OR NEW.referred_by IS NOT NULL
         OR NEW.dodo_customer_id IS NOT NULL
         OR NEW.razorpay_customer_id IS NOT NULL
         OR NEW.billing_country IS NOT NULL THEN
        RAISE EXCEPTION 'Billing and referral columns are server-managed';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.role IS DISTINCT FROM OLD.role
         OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
         OR NEW.referred_by IS DISTINCT FROM OLD.referred_by
         OR NEW.dodo_customer_id IS DISTINCT FROM OLD.dodo_customer_id
         OR NEW.razorpay_customer_id IS DISTINCT FROM OLD.razorpay_customer_id
         OR NEW.billing_country IS DISTINCT FROM OLD.billing_country
         OR NEW.id IS DISTINCT FROM OLD.id
         OR NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Role, identity, billing, and referral columns are server-managed';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.tg_protect_billing_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tg_users_protect_billing ON public.users;
CREATE TRIGGER tg_users_protect_billing
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_protect_billing_columns();

-- 2. Defense-in-depth: column-level UPDATE privileges on public.users
--    All privileged mutations (provisioning, role, billing, referrals, email) run via service_role.
REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.users TO authenticated;
GRANT UPDATE (first_name, last_name, caregiver_timezone) ON TABLE public.users TO authenticated;
GRANT ALL ON TABLE public.users TO service_role;

-- 3. Revoke all direct client privileges on server-only tables
REVOKE ALL ON TABLE public.affiliate_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.affiliate_ledger TO service_role;

REVOKE ALL ON TABLE public.processed_webhooks FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.processed_webhooks TO service_role;

REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.audit_logs TO service_role;

REVOKE ALL ON TABLE public.feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.feedback TO service_role;

REVOKE ALL ON TABLE public.preview_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.preview_tokens TO service_role;

-- 4. Least-privilege SELECT-only for authenticated on billing tables (no client INSERT/UPDATE/DELETE)
REVOKE ALL ON TABLE public.subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.subscriptions TO authenticated;
GRANT ALL ON TABLE public.subscriptions TO service_role;

REVOKE ALL ON TABLE public.razorpay_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.razorpay_orders TO authenticated;
GRANT ALL ON TABLE public.razorpay_orders TO service_role;

REVOKE ALL ON TABLE public.usage_counters FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.usage_counters TO authenticated;
GRANT ALL ON TABLE public.usage_counters TO service_role;

-- 5. Strip anon access from all private app/health tables
REVOKE ALL ON TABLE
  public.analytics_snapshots,
  public.chat_messages,
  public.checkin_preferences,
  public.conditions,
  public.doctors,
  public.elders,
  public.family_invites,
  public.family_members,
  public.lab_results,
  public.library_settings,
  public.medications,
  public.notifications,
  public.patient_doctor_relations,
  public.patients,
  public.reports,
  public.whatsapp_activity_logs
FROM PUBLIC, anon;

-- 6. Scope whatsapp_activity_logs policy explicitly to authenticated (was {public})
DROP POLICY IF EXISTS "Caregivers can view own whatsapp activity logs" ON public.whatsapp_activity_logs;
CREATE POLICY "Caregivers can view own whatsapp activity logs"
  ON public.whatsapp_activity_logs
  FOR SELECT
  TO authenticated
  USING (((SELECT auth.uid())::text = caregiver_id) OR ((SELECT auth.uid())::text = elder_id));
