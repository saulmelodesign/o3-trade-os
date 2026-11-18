ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS setup_amount numeric,
  ADD COLUMN IF NOT EXISTS mrr_amount numeric,
  ADD COLUMN IF NOT EXISTS closed_at date,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'aberto',
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS priority text,
  ADD COLUMN IF NOT EXISTS action_plan text,
  ADD COLUMN IF NOT EXISTS loss_reason text;

UPDATE public.deals d SET status = CASE WHEN s.is_won THEN 'ganho' WHEN s.is_lost THEN 'perdido' ELSE 'aberto' END
FROM public.stages s WHERE s.id = d.stage_id;

ALTER TABLE public.deals ADD CONSTRAINT deals_status_chk CHECK (status IN ('aberto','ganho','perdido'));
ALTER TABLE public.deals ADD CONSTRAINT deals_priority_chk CHECK (priority IS NULL OR priority IN ('baixa','media','alta'));

ALTER TABLE public.stages ADD COLUMN IF NOT EXISTS probability integer;
UPDATE public.stages SET probability = CASE WHEN is_won THEN 100 WHEN is_lost THEN 0 ELSE LEAST(90, 10 + position * 15) END WHERE probability IS NULL;
ALTER TABLE public.stages ADD CONSTRAINT stages_probability_chk CHECK (probability IS NULL OR (probability BETWEEN 0 AND 100));

CREATE TABLE public.deal_stage_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  from_stage_id uuid,
  to_stage_id uuid,
  from_status text,
  to_status text,
  actor_id uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deal_stage_history_deal_idx ON public.deal_stage_history(tenant_id, deal_id, changed_at);
GRANT SELECT ON public.deal_stage_history TO authenticated;
GRANT ALL ON public.deal_stage_history TO service_role;
ALTER TABLE public.deal_stage_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant members read" ON public.deal_stage_history FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "seller blocked" ON public.deal_stage_history AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));

CREATE OR REPLACE FUNCTION public.deal_stage_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.stage_id IS DISTINCT FROM OLD.stage_id THEN
    SELECT is_won, is_lost INTO s FROM public.stages WHERE id = NEW.stage_id;
    NEW.status := CASE WHEN s.is_won THEN 'ganho' WHEN s.is_lost THEN 'perdido' ELSE 'aberto' END;
    IF NEW.status <> 'aberto' AND NEW.closed_at IS NULL AND TG_OP = 'UPDATE' THEN
      NEW.closed_at := (now() AT TIME ZONE COALESCE((SELECT timezone FROM public.tenants WHERE id = NEW.tenant_id), 'America/Sao_Paulo'))::date;
    END IF;
    IF NEW.status = 'aberto' THEN NEW.closed_at := NULL; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER deals_stage_sync BEFORE INSERT OR UPDATE OF stage_id ON public.deals FOR EACH ROW EXECUTE FUNCTION public.deal_stage_sync();

CREATE OR REPLACE FUNCTION public.deal_stage_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.deal_stage_history(tenant_id, deal_id, to_stage_id, to_status, actor_id) VALUES (NEW.tenant_id, NEW.id, NEW.stage_id, NEW.status, auth.uid());
  ELSIF NEW.stage_id IS DISTINCT FROM OLD.stage_id THEN
    INSERT INTO public.deal_stage_history(tenant_id, deal_id, from_stage_id, to_stage_id, from_status, to_status, actor_id) VALUES (NEW.tenant_id, NEW.id, OLD.stage_id, NEW.stage_id, OLD.status, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER deals_stage_log AFTER INSERT OR UPDATE OF stage_id ON public.deals FOR EACH ROW EXECUTE FUNCTION public.deal_stage_log();
REVOKE EXECUTE ON FUNCTION public.deal_stage_sync() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.deal_stage_log() FROM PUBLIC, anon, authenticated;

CREATE TABLE public.sales_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL REFERENCES public.memberships(id) ON DELETE CASCADE,
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  quarter integer NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  metric text NOT NULL CHECK (metric IN ('setup','mrr')),
  amount numeric NOT NULL CHECK (amount >= 0),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, membership_id, year, quarter, metric)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sales_goals TO authenticated;
GRANT ALL ON public.sales_goals TO service_role;
ALTER TABLE public.sales_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant members read" ON public.sales_goals FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id));
CREATE POLICY "managers insert" ON public.sales_goals FOR INSERT TO authenticated WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "managers update" ON public.sales_goals FOR UPDATE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[])) WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "managers delete" ON public.sales_goals FOR DELETE TO authenticated USING (public.has_tenant_role(tenant_id, ARRAY['admin','gestor']::tenant_role[]));
CREATE POLICY "seller blocked" ON public.sales_goals AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.is_seller(tenant_id));