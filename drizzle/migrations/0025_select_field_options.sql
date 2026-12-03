-- Shared choice catalogue for CRM and Operations. Keys stay stable after use.
CREATE TABLE IF NOT EXISTS public.crm_select_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('contact','company','deal')),
  internal_name text NOT NULL CHECK (internal_name ~ '^[a-z][a-z0-9_]{1,63}$'),
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
  multiple boolean NOT NULL DEFAULT false,
  required boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,id), UNIQUE (tenant_id,entity_type,internal_name)
);
CREATE TABLE IF NOT EXISTS public.select_field_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  crm_field_id uuid REFERENCES public.crm_select_fields(id) ON DELETE CASCADE,
  process_field_id uuid REFERENCES public.process_fields(id) ON DELETE CASCADE,
  internal_name text NOT NULL CHECK (length(trim(internal_name)) BETWEEN 1 AND 120),
  label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
  position integer NOT NULL CHECK (position >= 0),
  in_forms boolean NOT NULL DEFAULT true,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((crm_field_id IS NOT NULL) <> (process_field_id IS NOT NULL)),
  UNIQUE (tenant_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS select_options_crm_key ON public.select_field_options(crm_field_id,internal_name) WHERE crm_field_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS select_options_process_key ON public.select_field_options(process_field_id,internal_name) WHERE process_field_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS select_options_crm_order ON public.select_field_options(crm_field_id,position);
CREATE INDEX IF NOT EXISTS select_options_process_order ON public.select_field_options(process_field_id,position);
CREATE TABLE IF NOT EXISTS public.crm_select_values (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  field_id uuid NOT NULL REFERENCES public.crm_select_fields(id) ON DELETE CASCADE,
  record_id uuid NOT NULL,
  value jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(value)='array'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,field_id,record_id)
);
CREATE INDEX IF NOT EXISTS crm_select_values_record ON public.crm_select_values(tenant_id,record_id);
CREATE OR REPLACE FUNCTION public.delete_crm_select_values() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 DELETE FROM crm_select_values WHERE tenant_id=OLD.tenant_id AND record_id=OLD.id;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS delete_contact_select_values ON public.contacts;
DROP TRIGGER IF EXISTS delete_company_select_values ON public.companies;
DROP TRIGGER IF EXISTS delete_deal_select_values ON public.deals;
CREATE TRIGGER delete_contact_select_values AFTER DELETE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.delete_crm_select_values();
CREATE TRIGGER delete_company_select_values AFTER DELETE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.delete_crm_select_values();
CREATE TRIGGER delete_deal_select_values AFTER DELETE ON public.deals FOR EACH ROW EXECUTE FUNCTION public.delete_crm_select_values();
-- The lead-status property shown in the reference is a configurable CRM field.
INSERT INTO public.crm_select_fields(tenant_id,entity_type,internal_name,label)
SELECT id,'contact','status_do_lead','Status do lead' FROM public.tenants ON CONFLICT DO NOTHING;
INSERT INTO public.select_field_options(tenant_id,crm_field_id,internal_name,label,position)
SELECT f.tenant_id,f.id,o.key,o.label,o.pos FROM public.crm_select_fields f
CROSS JOIN (VALUES ('new','Novo',0),('open','Prospecção',1),('in_progress','Qualificando',2),('open_deal','Open Deal',3),('unqualified','Desqualificado',4),('attempted_to_contact','Impossível contactar',5)) AS o(key,label,pos)
WHERE f.entity_type='contact' AND f.internal_name='status_do_lead' ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.seed_lead_status_field() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE field_id uuid;
BEGIN
 INSERT INTO crm_select_fields(tenant_id,entity_type,internal_name,label) VALUES(NEW.id,'contact','status_do_lead','Status do lead') RETURNING id INTO field_id;
 INSERT INTO select_field_options(tenant_id,crm_field_id,internal_name,label,position) VALUES
 (NEW.id,field_id,'new','Novo',0),(NEW.id,field_id,'open','Prospecção',1),(NEW.id,field_id,'in_progress','Qualificando',2),
 (NEW.id,field_id,'open_deal','Open Deal',3),(NEW.id,field_id,'unqualified','Desqualificado',4),(NEW.id,field_id,'attempted_to_contact','Impossível contactar',5);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS seed_lead_status_after_tenant ON public.tenants;
CREATE TRIGGER seed_lead_status_after_tenant AFTER INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.seed_lead_status_field();
ALTER TABLE public.crm_select_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.select_field_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_select_values ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crm_select_fields_read ON public.crm_select_fields;
DROP POLICY IF EXISTS select_field_options_read ON public.select_field_options;
DROP POLICY IF EXISTS crm_select_values_read ON public.crm_select_values;
CREATE POLICY crm_select_fields_read ON public.crm_select_fields FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id) AND NOT public.is_seller(tenant_id));
CREATE POLICY select_field_options_read ON public.select_field_options FOR SELECT TO authenticated USING (
 public.is_tenant_member(tenant_id) AND NOT public.is_seller(tenant_id) AND
 (crm_field_id IS NOT NULL OR EXISTS (
  SELECT 1 FROM public.process_fields f
  WHERE f.id=process_field_id AND f.tenant_id=select_field_options.tenant_id AND public.process_access(f.tenant_id,f.definition_id)
 ))
);
CREATE POLICY crm_select_values_read ON public.crm_select_values FOR SELECT TO authenticated USING (public.is_tenant_member(tenant_id) AND NOT public.is_seller(tenant_id));
GRANT SELECT ON public.crm_select_fields,public.select_field_options,public.crm_select_values TO authenticated;
GRANT ALL ON public.crm_select_fields,public.select_field_options,public.crm_select_values TO service_role;
-- Existing Operations choices are already the stored values; keep them verbatim.
INSERT INTO public.select_field_options(tenant_id,process_field_id,internal_name,label,position)
SELECT f.tenant_id,f.id,v.name,v.name,(v.ord-1)::integer
FROM public.process_fields f
CROSS JOIN LATERAL jsonb_array_elements_text(f.options) WITH ORDINALITY AS v(name,ord)
WHERE f.type IN ('select','multiselect')
ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.sync_process_select_options() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.type IN ('select','multiselect') THEN
  INSERT INTO select_field_options(tenant_id,process_field_id,internal_name,label,position)
  SELECT NEW.tenant_id,NEW.id,v.name,v.name,(v.ord-1)::integer
  FROM jsonb_array_elements_text(NEW.options) WITH ORDINALITY AS v(name,ord)
  ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS process_select_options_sync ON public.process_fields;
CREATE TRIGGER process_select_options_sync AFTER INSERT OR UPDATE OF options ON public.process_fields
FOR EACH ROW EXECUTE FUNCTION public.sync_process_select_options();

CREATE OR REPLACE FUNCTION public.select_option_counts(_tenant uuid,_kind text,_field uuid)
RETURNS TABLE(internal_name text, usage_count bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_tenant_member(_tenant) OR public.is_seller(_tenant) THEN RAISE EXCEPTION 'Sem acesso'; END IF;
 IF _kind='process' THEN
  IF NOT EXISTS (SELECT 1 FROM process_fields f WHERE f.id=_field AND f.tenant_id=_tenant AND public.process_access(_tenant,f.definition_id)) THEN RAISE EXCEPTION 'Campo não encontrado'; END IF;
  RETURN QUERY SELECT o.internal_name, count(c.id)::bigint FROM select_field_options o
   LEFT JOIN process_fields f ON f.id=o.process_field_id
   LEFT JOIN process_cases c ON c.tenant_id=_tenant AND c.definition_id=f.definition_id
    AND (c.values->>f.key=o.internal_name OR (jsonb_typeof(c.values->f.key)='array' AND c.values->f.key @> jsonb_build_array(o.internal_name)))
   WHERE o.tenant_id=_tenant AND o.process_field_id=_field GROUP BY o.internal_name;
 ELSIF _kind='crm' THEN
  IF NOT EXISTS (SELECT 1 FROM crm_select_fields f WHERE f.id=_field AND f.tenant_id=_tenant) THEN RAISE EXCEPTION 'Campo não encontrado'; END IF;
  RETURN QUERY SELECT o.internal_name,count(v.record_id)::bigint FROM select_field_options o
   LEFT JOIN crm_select_values v ON v.tenant_id=_tenant AND v.field_id=_field AND v.value @> jsonb_build_array(o.internal_name)
   WHERE o.tenant_id=_tenant AND o.crm_field_id=_field GROUP BY o.internal_name;
 ELSE RAISE EXCEPTION 'Tipo de campo inválido'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.select_option_counts(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.select_option_counts(uuid,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_select_options(_tenant uuid,_kind text,_field uuid,_options jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f process_fields; previous record; item jsonb; pos integer:=0; used bigint; names text[]:='{}';
BEGIN
 IF NOT public.has_tenant_role(_tenant,ARRAY['admin','gestor']::tenant_role[]) OR public.is_seller(_tenant) THEN RAISE EXCEPTION 'Somente administradores e gestores configuram campos'; END IF;
 IF jsonb_typeof(_options)<>'array' OR jsonb_array_length(_options) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Informe de 1 a 100 opções'; END IF;
 IF _kind='process' THEN
  SELECT * INTO f FROM process_fields WHERE tenant_id=_tenant AND id=_field AND type IN ('select','multiselect') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campo não encontrado'; END IF;
 ELSIF _kind='crm' THEN
  PERFORM 1 FROM crm_select_fields WHERE tenant_id=_tenant AND id=_field FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Campo não encontrado'; END IF;
 ELSE RAISE EXCEPTION 'Tipo de campo inválido'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_options) LOOP
  IF length(trim(coalesce(item->>'internal_name',''))) NOT BETWEEN 1 AND 120 OR length(trim(coalesce(item->>'label',''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Nome interno ou rótulo inválido'; END IF;
  IF item->>'internal_name'=ANY(names) THEN RAISE EXCEPTION 'Nomes internos repetidos'; END IF;
  names:=array_append(names,item->>'internal_name');
 END LOOP;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(_options) x WHERE coalesce((x->>'in_forms')::boolean,true) AND NOT coalesce((x->>'archived')::boolean,false)) THEN RAISE EXCEPTION 'Deixe pelo menos uma opção ativa nos formulários'; END IF;
 FOR previous IN SELECT * FROM select_field_options WHERE tenant_id=_tenant AND ((_kind='process' AND process_field_id=_field) OR (_kind='crm' AND crm_field_id=_field)) LOOP
  IF NOT previous.internal_name=ANY(names) THEN
   IF _kind='process' THEN
    SELECT count(*) INTO used FROM process_cases c WHERE c.tenant_id=_tenant AND c.definition_id=f.definition_id AND (c.values->>f.key=previous.internal_name OR (jsonb_typeof(c.values->f.key)='array' AND c.values->f.key @> jsonb_build_array(previous.internal_name)));
   ELSE SELECT count(*) INTO used FROM crm_select_values v WHERE v.tenant_id=_tenant AND v.field_id=_field AND v.value @> jsonb_build_array(previous.internal_name); END IF;
   IF used>0 THEN RAISE EXCEPTION 'Opção em uso: arquive em vez de excluir'; END IF;
   DELETE FROM select_field_options WHERE id=previous.id;
  END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(_options) LOOP
  INSERT INTO select_field_options(tenant_id,crm_field_id,process_field_id,internal_name,label,position,in_forms,archived)
  VALUES(_tenant,CASE WHEN _kind='crm' THEN _field END,CASE WHEN _kind='process' THEN _field END,item->>'internal_name',trim(item->>'label'),pos,coalesce((item->>'in_forms')::boolean,true),coalesce((item->>'archived')::boolean,false))
  ON CONFLICT DO NOTHING;
  UPDATE select_field_options SET label=trim(item->>'label'),position=pos,in_forms=coalesce((item->>'in_forms')::boolean,true),archived=coalesce((item->>'archived')::boolean,false)
   WHERE tenant_id=_tenant AND internal_name=item->>'internal_name' AND ((_kind='process' AND process_field_id=_field) OR (_kind='crm' AND crm_field_id=_field));
  pos:=pos+1;
 END LOOP;
 IF _kind='process' THEN
  UPDATE process_fields SET options=(SELECT jsonb_agg(internal_name ORDER BY position) FROM select_field_options WHERE process_field_id=_field) WHERE id=_field;
  UPDATE process_definitions SET version=version+1 WHERE id=f.definition_id;
  INSERT INTO process_events(tenant_id,definition_id,kind,description,data,actor_id) VALUES(_tenant,f.definition_id,'field_changed','Opções do campo alteradas',jsonb_build_object('field_id',_field),auth.uid());
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_select_options(uuid,text,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_select_options(uuid,text,uuid,jsonb) TO authenticated;
