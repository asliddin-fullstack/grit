CREATE TABLE public.hero_state (
  user_id uuid PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hero_state TO authenticated;
GRANT ALL ON public.hero_state TO service_role;
ALTER TABLE public.hero_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.hero_state FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.hero_state FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own update" ON public.hero_state FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.hero_state FOR DELETE TO authenticated USING (auth.uid() = user_id);