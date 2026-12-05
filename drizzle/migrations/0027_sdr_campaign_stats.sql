-- Aggregate recipient status in Postgres so the SDR screen never downloads
-- the full recipient list merely to display campaign progress.
CREATE INDEX IF NOT EXISTS campaign_recipients_summary_idx
  ON public.campaign_recipients (tenant_id, campaign_id, status);

CREATE INDEX IF NOT EXISTS deals_dashboard_period_idx
  ON public.deals (tenant_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.sdr_campaign_stats(_tenant uuid)
RETURNS TABLE (campaign_id uuid, total bigint, sent bigint, suppressed bigint, pending bigint, failed bigint, uncertain bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT r.campaign_id,
    count(*) AS total,
    count(*) FILTER (WHERE r.status = 'enviado') AS sent,
    count(*) FILTER (WHERE r.status = 'suprimido') AS suppressed,
    count(*) FILTER (WHERE r.status = 'pendente') AS pending,
    count(*) FILTER (WHERE r.status = 'falhou') AS failed,
    count(*) FILTER (WHERE r.status = 'incerto') AS uncertain
  FROM public.campaign_recipients r
  WHERE r.tenant_id = _tenant
    AND public.is_tenant_member(_tenant)
    AND NOT public.is_seller(_tenant)
  GROUP BY r.campaign_id;
$$;
REVOKE ALL ON FUNCTION public.sdr_campaign_stats(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sdr_campaign_stats(uuid) TO authenticated;

-- Dashboard needs only aggregated deal values, not every deal record.
CREATE OR REPLACE FUNCTION public.dashboard_deal_metrics(_tenant uuid, _since timestamptz, _company uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH scoped AS (
    SELECT d.stage_id, s.name, s.position, s.is_closed,
      d.setup_amount AS setup, d.mrr_amount AS mrr,
      CASE WHEN d.setup_amount IS NULL AND d.mrr_amount IS NULL
        THEN d.amount ELSE coalesce(d.setup_amount, 0) + coalesce(d.mrr_amount, 0) END AS initial
    FROM public.deals d JOIN public.stages s ON s.id = d.stage_id
    WHERE d.tenant_id = _tenant
      AND (_since IS NULL OR d.created_at >= _since)
      AND (_company IS NULL OR d.company_id = _company)
      AND public.is_tenant_member(_tenant)
      AND NOT public.is_seller(_tenant)
  ), totals AS (
    SELECT count(*) AS count,
      CASE WHEN count(*) = 0 THEN 0 WHEN count(initial) = 0 THEN NULL ELSE sum(initial) END AS amount,
      CASE WHEN count(*) = 0 THEN 0 WHEN count(setup) = 0 THEN NULL ELSE sum(setup) END AS setup,
      CASE WHEN count(*) = 0 THEN 0 WHEN count(mrr) = 0 THEN NULL ELSE sum(mrr) END AS mrr
    FROM scoped WHERE NOT is_closed
  ), stage_totals AS (
    SELECT stage_id, name, position, count(*) AS count, coalesce(sum(initial), 0) AS amount
    FROM scoped GROUP BY stage_id, name, position
  )
  SELECT jsonb_build_object(
    'openDeals', (SELECT to_jsonb(t) FROM totals t),
    'stages', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'name', name, 'position', position, 'count', count, 'amount', amount
    ) ORDER BY position, stage_id) FROM stage_totals), '[]'::jsonb)
  );
$$;
REVOKE ALL ON FUNCTION public.dashboard_deal_metrics(uuid, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dashboard_deal_metrics(uuid, timestamptz, uuid) TO authenticated;

-- The HubSpot cursor changes frequently. Merge just its JSON key in one
-- statement, preserving unrelated tenant settings during concurrent writes.
CREATE OR REPLACE FUNCTION public.merge_hubspot_sync_state(_tenant uuid, _patch jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  UPDATE public.tenants
  SET settings = jsonb_set(
    coalesce(settings, '{}'::jsonb),
    '{hubspotSync}',
    coalesce(settings->'hubspotSync', '{}'::jsonb) || _patch,
    true
  )
  WHERE id = _tenant
  RETURNING settings->'hubspotSync';
$$;
REVOKE ALL ON FUNCTION public.merge_hubspot_sync_state(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_hubspot_sync_state(uuid, jsonb) TO service_role;

-- Edit one automation draft under a row lock. A concurrent HubSpot cursor
-- update or another draft edit cannot overwrite it.
CREATE OR REPLACE FUNCTION public.change_automation_draft(_tenant uuid, _flow jsonb, _delete boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE existing jsonb; changed jsonb; flow_id text;
BEGIN
  flow_id := _flow->>'id';
  IF coalesce(flow_id, '') = '' THEN RAISE EXCEPTION 'Fluxo sem identificação'; END IF;
  SELECT settings->'communicationAutomationDrafts' INTO existing
  FROM public.tenants WHERE id = _tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Empresa não encontrada'; END IF;
  IF jsonb_typeof(existing) IS DISTINCT FROM 'array' THEN existing := '[]'::jsonb; END IF;
  SELECT coalesce(jsonb_agg(
    CASE WHEN NOT _delete AND item->>'id' = flow_id THEN _flow ELSE item END ORDER BY ord
  ), '[]'::jsonb) INTO changed
  FROM jsonb_array_elements(existing) WITH ORDINALITY AS e(item, ord)
  WHERE NOT _delete OR item->>'id' <> flow_id;
  IF NOT _delete AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(existing) item WHERE item->>'id' = flow_id) THEN
    changed := changed || jsonb_build_array(_flow);
  END IF;
  IF jsonb_array_length(changed) > 30 THEN RAISE EXCEPTION 'Limite de 30 fluxos'; END IF;
  UPDATE public.tenants SET settings = jsonb_set(coalesce(settings, '{}'::jsonb),
    '{communicationAutomationDrafts}', changed, true) WHERE id = _tenant;
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.change_automation_draft(uuid, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_automation_draft(uuid, jsonb, boolean) TO service_role;
