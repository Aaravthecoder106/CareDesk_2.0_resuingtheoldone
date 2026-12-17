-- CareDesk 2.0: WhatsApp Interactive Consent Pairing, Daily AI Check-ins & Activity Log

ALTER TABLE public.elders
  ADD COLUMN IF NOT EXISTS relationship TEXT,
  ADD COLUMN IF NOT EXISTS consent_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS consent_requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS consent_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consent_error TEXT,
  ADD COLUMN IF NOT EXISTS daily_checkin_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS daily_checkin_time TEXT NOT NULL DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS last_checkin_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_inbound_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'elders_consent_status_check'
  ) THEN
    ALTER TABLE public.elders
      ADD CONSTRAINT elders_consent_status_check
      CHECK (consent_status IN ('pending', 'accepted', 'declined'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_elders_checkin_due
  ON public.elders (consent_status, daily_checkin_enabled, daily_checkin_time);

CREATE TABLE IF NOT EXISTS public.whatsapp_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  elder_record_id UUID REFERENCES public.elders(id) ON DELETE CASCADE,
  elder_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  caregiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  kind TEXT NOT NULL CHECK (kind IN ('consent_invite', 'consent_reply', 'daily_checkin', 'report_ingest', 'caregiver_note', 'ai_reply')),
  body TEXT NOT NULL,
  provider TEXT,
  provider_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_activity_caregiver_created
  ON public.whatsapp_activity_logs (caregiver_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wa_activity_elder_created
  ON public.whatsapp_activity_logs (elder_record_id, created_at DESC);

ALTER TABLE public.whatsapp_activity_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'whatsapp_activity_logs'
      AND policyname = 'Caregivers can view own whatsapp activity logs'
  ) THEN
    CREATE POLICY "Caregivers can view own whatsapp activity logs"
      ON public.whatsapp_activity_logs
      FOR SELECT
      USING (auth.uid()::text = caregiver_id OR auth.uid()::text = elder_id);
  END IF;
END $$;
