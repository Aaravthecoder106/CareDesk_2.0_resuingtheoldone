CREATE TABLE IF NOT EXISTS public.elders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  elder_id     TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  caregiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  phone_number TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS elders_phone_number_idx ON public.elders(phone_number);
CREATE INDEX IF NOT EXISTS elders_caregiver_idx ON public.elders(caregiver_id);
CREATE INDEX IF NOT EXISTS elders_elder_idx ON public.elders(elder_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.elders TO authenticated;
GRANT ALL ON public.elders TO service_role;
ALTER TABLE public.elders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "elders read own or caregiver" ON public.elders;
CREATE POLICY "elders read own or caregiver" ON public.elders
  FOR SELECT TO authenticated
  USING (auth.uid()::text = elder_id OR auth.uid()::text = caregiver_id);

DROP POLICY IF EXISTS "elders manage caregiver" ON public.elders;
CREATE POLICY "elders manage caregiver" ON public.elders
  FOR ALL TO authenticated
  USING (auth.uid()::text = caregiver_id)
  WITH CHECK (auth.uid()::text = caregiver_id);

DROP TRIGGER IF EXISTS tg_elders_updated ON public.elders;
CREATE TRIGGER tg_elders_updated BEFORE UPDATE ON public.elders
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
