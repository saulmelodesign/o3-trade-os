-- Additive migration: no change to existing cases, messages or approval outcomes.
ALTER TABLE public.deals ALTER COLUMN amount DROP NOT NULL;
ALTER TABLE public.deals ALTER COLUMN amount DROP DEFAULT;

CREATE TABLE public.process_definitions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 kind text NOT NULL CHECK(kind IN ('compliance','juridico','onboarding')), label text NOT NULL,
 stages jsonb NOT NULL CHECK(jsonb_typeof(stages)='array'), version integer NOT NULL DEFAULT 1,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,kind)
);
CREATE TABLE public.process_grants (
 tenant_id uuid NOT NULL, definition_id uuid NOT NULL, user_id uuid NOT NULL,
 can_edit boolean NOT NULL DEFAULT false, can_decide boolean NOT NULL DEFAULT false,
 PRIMARY KEY(tenant_id,definition_id,user_id),
 FOREIGN KEY(tenant_id,definition_id) REFERENCES public.process_definitions(tenant_id,id),
 FOREIGN KEY(tenant_id,user_id) REFERENCES public.memberships(tenant_id,user_id)
);
CREATE TABLE public.process_fields (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, definition_id uuid NOT NULL,
 key text NOT NULL CHECK(key ~ '^[a-z][a-z0-9_]{1,63}$'), label text NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 120),
 type text NOT NULL CHECK(type IN ('text','textarea','number','money','date','email','select','multiselect','boolean','document')),
 options jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(options)='array'),
 required_create boolean NOT NULL DEFAULT false, required_stages text[] NOT NULL DEFAULT '{}',
 validation jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(validation)='object'),
 position integer NOT NULL DEFAULT 0, archived boolean NOT NULL DEFAULT false,
 FOREIGN KEY(tenant_id,definition_id) REFERENCES public.process_definitions(tenant_id,id),
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,definition_id,key), CHECK(type<>'document' OR NOT required_create)
);
CREATE TABLE public.process_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, definition_id uuid NOT NULL,
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 200), stage_key text NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','approved','rejected','completed','cancelled')),
 company_id uuid, contact_id uuid, deal_id uuid, owner_id uuid, due_at date,
 priority text NOT NULL DEFAULT 'media' CHECK(priority IN ('baixa','media','alta','urgente')),
 values jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(values)='object'), version integer NOT NULL DEFAULT 1,
 request_key uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,definition_id) REFERENCES public.process_definitions(tenant_id,id),
 FOREIGN KEY(tenant_id,company_id) REFERENCES public.companies(tenant_id,id),
 FOREIGN KEY(tenant_id,contact_id) REFERENCES public.contacts(tenant_id,id),
 FOREIGN KEY(tenant_id,deal_id) REFERENCES public.deals(tenant_id,id),
 FOREIGN KEY(tenant_id,owner_id) REFERENCES public.memberships(tenant_id,user_id),
 CHECK(num_nonnulls(company_id,contact_id,deal_id)>0), UNIQUE(tenant_id,id), UNIQUE(tenant_id,request_key)
);
CREATE TABLE public.process_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, case_id uuid NOT NULL,
 field_id uuid, name text NOT NULL, mime text NOT NULL, size integer NOT NULL CHECK(size BETWEEN 1 AND 10485760),
 storage_path text NOT NULL UNIQUE, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,case_id) REFERENCES public.process_cases(tenant_id,id),
 FOREIGN KEY(tenant_id,field_id) REFERENCES public.process_fields(tenant_id,id)
);
CREATE TABLE public.process_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, definition_id uuid NOT NULL,
 case_id uuid, kind text NOT NULL, description text NOT NULL, data jsonb NOT NULL DEFAULT '{}',
 actor_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,definition_id) REFERENCES public.process_definitions(tenant_id,id),
 FOREIGN KEY(tenant_id,case_id) REFERENCES public.process_cases(tenant_id,id)
);
ALTER TABLE public.tasks ADD COLUMN process_case_id uuid, ADD COLUMN required_stages text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.tasks ADD CONSTRAINT task_process_case_fk FOREIGN KEY(tenant_id,process_case_id) REFERENCES public.process_cases(tenant_id,id);
ALTER TABLE public.notes ADD COLUMN process_case_id uuid;
ALTER TABLE public.notes ADD CONSTRAINT note_process_case_fk FOREIGN KEY(tenant_id,process_case_id) REFERENCES public.process_cases(tenant_id,id);
CREATE INDEX ON public.process_cases(tenant_id,definition_id,updated_at DESC,id);
CREATE INDEX ON public.process_cases(tenant_id,deal_id);
CREATE INDEX ON public.process_cases(tenant_id,company_id);
CREATE INDEX ON public.process_cases(tenant_id,contact_id);
CREATE INDEX ON public.process_cases(tenant_id,owner_id);
CREATE INDEX ON public.process_fields(tenant_id,definition_id,position);
CREATE INDEX ON public.process_documents(tenant_id,case_id,field_id);
CREATE INDEX ON public.process_events(tenant_id,case_id,created_at DESC);
CREATE INDEX ON public.tasks(tenant_id,process_case_id);
CREATE INDEX ON public.notes(tenant_id,process_case_id);

CREATE FUNCTION public.process_access(_tenant uuid,_definition uuid,_mode text DEFAULT 'read')
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_tenant_member(_tenant) AND NOT public.is_seller(_tenant) AND
 (public.has_tenant_role(_tenant,ARRAY['admin','gestor']::public.tenant_role[]) OR
 (_mode<>'configure' AND EXISTS(SELECT 1 FROM public.process_grants g WHERE g.tenant_id=_tenant AND g.definition_id=_definition AND g.user_id=auth.uid()
 AND (_mode='read' OR (_mode='edit' AND g.can_edit) OR (_mode='decide' AND g.can_decide)))))
$$;
CREATE FUNCTION public.process_case_access(_tenant uuid,_case uuid,_mode text DEFAULT 'read')
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.process_cases c WHERE c.tenant_id=_tenant AND c.id=_case AND public.process_access(_tenant,c.definition_id,_mode))
$$;
REVOKE ALL ON FUNCTION public.process_access(uuid,uuid,text), public.process_case_access(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.process_access(uuid,uuid,text), public.process_case_access(uuid,uuid,text) TO authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['process_definitions','process_fields','process_cases','process_documents','process_events','process_grants'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 EXECUTE format('REVOKE INSERT,UPDATE,DELETE ON public.%I FROM authenticated,anon',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;
CREATE POLICY process_def_read ON public.process_definitions FOR SELECT TO authenticated USING(public.process_access(tenant_id,id));
CREATE POLICY process_fields_read ON public.process_fields FOR SELECT TO authenticated USING(public.process_access(tenant_id,definition_id));
CREATE POLICY process_cases_read ON public.process_cases FOR SELECT TO authenticated USING(public.process_access(tenant_id,definition_id));
CREATE POLICY process_documents_read ON public.process_documents FOR SELECT TO authenticated USING(public.process_case_access(tenant_id,case_id));
CREATE POLICY process_events_read ON public.process_events FOR SELECT TO authenticated USING(public.process_access(tenant_id,definition_id));
CREATE POLICY process_grants_read ON public.process_grants FOR SELECT TO authenticated USING(public.process_access(tenant_id,definition_id,'configure') OR user_id=auth.uid());
CREATE POLICY process_tasks_read ON public.tasks AS RESTRICTIVE FOR SELECT TO authenticated USING(process_case_id IS NULL OR public.process_case_access(tenant_id,process_case_id));
CREATE POLICY process_tasks_insert ON public.tasks AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(process_case_id IS NULL);
CREATE POLICY process_tasks_update ON public.tasks AS RESTRICTIVE FOR UPDATE TO authenticated USING(process_case_id IS NULL) WITH CHECK(process_case_id IS NULL);
CREATE POLICY process_tasks_delete ON public.tasks AS RESTRICTIVE FOR DELETE TO authenticated USING(process_case_id IS NULL);
CREATE POLICY process_notes_read ON public.notes AS RESTRICTIVE FOR SELECT TO authenticated USING(process_case_id IS NULL OR public.process_case_access(tenant_id,process_case_id));
CREATE POLICY process_notes_insert ON public.notes AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(process_case_id IS NULL);
CREATE POLICY process_notes_update ON public.notes AS RESTRICTIVE FOR UPDATE TO authenticated USING(process_case_id IS NULL);
CREATE POLICY process_notes_delete ON public.notes AS RESTRICTIVE FOR DELETE TO authenticated USING(process_case_id IS NULL);

CREATE FUNCTION public.process_field_active(_field public.process_fields,_values jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$ SELECT NOT _field.archived AND (NOT (_field.validation ? 'when') OR coalesce((_values->>(_field.validation->'when'->>'key'))=(_field.validation->'when'->>'equals'),false)) $$;
CREATE FUNCTION public.validate_process_values(_definition uuid,_values jsonb) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE f public.process_fields; v jsonb; txt text; n numeric; option_value jsonb; key_name text;
BEGIN
 IF jsonb_typeof(_values)<>'object' THEN RAISE EXCEPTION 'Campos inválidos'; END IF;
 FOR key_name IN SELECT jsonb_object_keys(_values) LOOP
 IF NOT EXISTS(SELECT 1 FROM process_fields WHERE definition_id=_definition AND key=key_name) THEN RAISE EXCEPTION 'Campo desconhecido: %',key_name; END IF;
 END LOOP;
 FOR f IN SELECT * FROM process_fields WHERE definition_id=_definition AND NOT archived LOOP
 IF NOT public.process_field_active(f,_values) THEN CONTINUE; END IF;
 v:=_values->f.key; txt:=_values->>f.key;
 IF v IS NULL OR v='null'::jsonb OR v='""'::jsonb OR v='[]'::jsonb THEN CONTINUE; END IF;
 IF f.type='document' THEN RAISE EXCEPTION '%: utilize o upload de documentos',f.label;
 ELSIF f.type IN ('number','money') THEN
 IF jsonb_typeof(v)<>'number' THEN RAISE EXCEPTION '%: número inválido',f.label; END IF;
 n:=txt::numeric;
 IF (f.type='money' AND n<0) OR (f.validation ? 'min' AND n<(f.validation->>'min')::numeric) OR (f.validation ? 'max' AND n>(f.validation->>'max')::numeric) THEN RAISE EXCEPTION '%: fora dos limites',f.label; END IF;
 ELSIF f.type='boolean' THEN IF jsonb_typeof(v)<>'boolean' THEN RAISE EXCEPTION '%: escolha Sim ou Não',f.label; END IF;
 ELSIF f.type='multiselect' THEN
 IF jsonb_typeof(v)<>'array' THEN RAISE EXCEPTION '%: opções inválidas',f.label; END IF;
 FOR option_value IN SELECT jsonb_array_elements(v) LOOP IF NOT f.options @> jsonb_build_array(option_value) THEN RAISE EXCEPTION '%: opção inválida',f.label; END IF; END LOOP;
 ELSE
 IF jsonb_typeof(v)<>'string' OR length(txt)>coalesce((f.validation->>'maxLength')::integer,CASE WHEN f.type='textarea' THEN 10000 ELSE 2000 END) THEN RAISE EXCEPTION '%: texto inválido',f.label; END IF;
 IF f.type='select' AND NOT f.options @> jsonb_build_array(txt) THEN RAISE EXCEPTION '%: opção inválida',f.label; END IF;
 IF f.type='email' AND txt !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION '%: e-mail inválido',f.label; END IF;
 IF f.type='date' AND (txt !~ '^\d{4}-\d{2}-\d{2}$' OR to_char(txt::date,'YYYY-MM-DD')<>txt) THEN RAISE EXCEPTION '%: data inválida',f.label; END IF;
 END IF;
 END LOOP;
END $$;
CREATE FUNCTION public.process_missing(_case public.process_cases,_stage text,_creating boolean DEFAULT false) RETURNS text[]
LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE f public.process_fields; missing text[]:='{}'; value jsonb; task record;
BEGIN
 FOR f IN SELECT * FROM process_fields WHERE tenant_id=_case.tenant_id AND definition_id=_case.definition_id LOOP
 IF NOT public.process_field_active(f,_case.values) OR NOT (CASE WHEN _creating THEN f.required_create ELSE _stage=ANY(f.required_stages) END) THEN CONTINUE; END IF;
 value:=_case.values->f.key;
 IF f.type='document' THEN
 IF NOT EXISTS(SELECT 1 FROM process_documents WHERE tenant_id=_case.tenant_id AND case_id=_case.id AND field_id=f.id) THEN missing:=array_append(missing,f.label); END IF;
 ELSIF value IS NULL OR value='null'::jsonb OR value='[]'::jsonb OR (jsonb_typeof(value)='string' AND trim(_case.values->>f.key)='') THEN missing:=array_append(missing,f.label);
 END IF;
 END LOOP;
 IF NOT _creating THEN FOR task IN SELECT title FROM tasks WHERE tenant_id=_case.tenant_id AND process_case_id=_case.id AND NOT done AND _stage=ANY(required_stages) LOOP missing:=array_append(missing,'Tarefa: '||task.title); END LOOP; END IF;
 RETURN missing;
END $$;

CREATE FUNCTION public.process_command(_tenant uuid,_definition uuid,_action text,_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d process_definitions; c process_cases; f process_fields; st jsonb; result jsonb; old_stage text; missing text[]; new_id uuid; item record; key_name text; related_deal record;
BEGIN
 IF _action IN ('field','stages','grant') THEN
 SELECT * INTO d FROM process_definitions WHERE tenant_id=_tenant AND id=_definition FOR UPDATE;
 ELSE SELECT * INTO d FROM process_definitions WHERE tenant_id=_tenant AND id=_definition FOR SHARE; END IF;
 IF NOT FOUND OR NOT process_access(_tenant,_definition,CASE WHEN _action IN ('field','stages','grant') THEN 'configure' ELSE 'edit' END) THEN RAISE EXCEPTION 'Sem permissão para este processo'; END IF;
 IF _action='field' THEN
 IF coalesce(_input->>'id','')<>'' THEN
 SELECT * INTO f FROM process_fields WHERE tenant_id=_tenant AND definition_id=_definition AND id=(_input->>'id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Campo não encontrado'; END IF;
 IF _input->>'type' IS DISTINCT FROM f.type OR _input->>'key' IS DISTINCT FROM f.key THEN RAISE EXCEPTION 'O tipo e a chave de um campo existente não podem mudar'; END IF;
 ELSE f.id:=gen_random_uuid(); f.key:=_input->>'key'; f.type:=_input->>'type'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(_input->'required_stages','[]')) x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d.stages) s WHERE s->>'key'=x)) THEN RAISE EXCEPTION 'Etapa obrigatória inválida'; END IF;
 IF f.id IS NOT NULL AND EXISTS(SELECT 1 FROM process_fields old WHERE old.id=f.id AND EXISTS(SELECT 1 FROM process_cases pc WHERE pc.definition_id=d.id AND pc.values ? f.key) AND NOT coalesce(_input->'options','[]') @> old.options) THEN RAISE EXCEPTION 'Preserve as opções já utilizadas nos casos'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(_input->'options','[]')) o WHERE jsonb_typeof(o)<>'string') THEN RAISE EXCEPTION 'Opções devem ser textos'; END IF;
 IF f.type IN ('select','multiselect') AND (jsonb_array_length(coalesce(_input->'options','[]'))<1 OR jsonb_array_length(coalesce(_input->'options','[]'))>100) THEN RAISE EXCEPTION 'Informe de 1 a 100 opções'; END IF;
 IF _input->'validation' ? 'when' AND NOT EXISTS(SELECT 1 FROM process_fields WHERE definition_id=_definition AND key=_input->'validation'->'when'->>'key' AND key<>f.key AND NOT archived) THEN RAISE EXCEPTION 'Condição do campo inválida'; END IF;
 IF _input->'validation' ? 'min' AND _input->'validation' ? 'max' AND (_input->'validation'->>'min')::numeric > (_input->'validation'->>'max')::numeric THEN RAISE EXCEPTION 'Limites inválidos'; END IF;
 INSERT INTO process_fields(id,tenant_id,definition_id,key,label,type,options,required_create,required_stages,validation,position,archived)
 VALUES(f.id,_tenant,_definition,f.key,trim(_input->>'label'),f.type,coalesce(_input->'options','[]'),coalesce((_input->>'required_create')::boolean,false),ARRAY(SELECT jsonb_array_elements_text(coalesce(_input->'required_stages','[]'))),coalesce(_input->'validation','{}'),coalesce((_input->>'position')::integer,0),coalesce((_input->>'archived')::boolean,false))
 ON CONFLICT(id) DO UPDATE SET label=EXCLUDED.label,options=EXCLUDED.options,required_create=EXCLUDED.required_create,required_stages=EXCLUDED.required_stages,validation=EXCLUDED.validation,position=EXCLUDED.position,archived=EXCLUDED.archived;
 UPDATE process_definitions SET version=version+1 WHERE id=d.id;
 INSERT INTO process_events(tenant_id,definition_id,kind,description,data,actor_id) VALUES(_tenant,d.id,'field_changed','Configuração de campo alterada',jsonb_build_object('field_id',f.id,'label',_input->>'label'),auth.uid());
 RETURN jsonb_build_object('id',f.id);
 ELSIF _action='stages' THEN
 IF jsonb_typeof(_input->'stages')<>'array' OR jsonb_array_length(_input->'stages') NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Etapas inválidas'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_input->'stages') s WHERE coalesce(s->>'key','') !~ '^[a-z][a-z0-9_]{1,63}$' OR length(trim(coalesce(s->>'label',''))) NOT BETWEEN 1 AND 120 OR coalesce(s->>'result','open') NOT IN ('open','approved','rejected','completed','cancelled')) OR (SELECT count(*)<>count(DISTINCT s->>'key') FROM jsonb_array_elements(_input->'stages') s) THEN RAISE EXCEPTION 'Chaves, nomes ou resultados de etapas inválidos'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.stages) old WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_input->'stages') n WHERE n->>'key'=old->>'key' AND coalesce(n->>'result','open')=coalesce(old->>'result','open'))) THEN RAISE EXCEPTION 'Etapas existentes devem ser preservadas com o mesmo resultado'; END IF;
 IF coalesce(_input->'stages'->0->>'result','open')<>'open' THEN RAISE EXCEPTION 'A primeira etapa deve ser de andamento'; END IF;
 UPDATE process_definitions SET stages=_input->'stages',version=version+1 WHERE id=d.id;
 INSERT INTO process_events(tenant_id,definition_id,kind,description,data,actor_id) VALUES(_tenant,d.id,'stages_changed','Etapas configuradas',jsonb_build_object('before',d.stages,'after',_input->'stages'),auth.uid());
 RETURN jsonb_build_object('ok',true);
 ELSIF _action='grant' THEN
 IF NOT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=(_input->>'user_id')::uuid AND status='active' AND role<>'vendedor') THEN RAISE EXCEPTION 'Usuário não elegível'; END IF;
 IF coalesce((_input->>'enabled')::boolean,true) THEN
 INSERT INTO process_grants(tenant_id,definition_id,user_id,can_edit,can_decide) VALUES(_tenant,d.id,(_input->>'user_id')::uuid,coalesce((_input->>'can_edit')::boolean,false),coalesce((_input->>'can_decide')::boolean,false)) ON CONFLICT(tenant_id,definition_id,user_id) DO UPDATE SET can_edit=EXCLUDED.can_edit,can_decide=EXCLUDED.can_decide;
 ELSE DELETE FROM process_grants WHERE tenant_id=_tenant AND definition_id=d.id AND user_id=(_input->>'user_id')::uuid; END IF;
 INSERT INTO process_events(tenant_id,definition_id,kind,description,data,actor_id) VALUES(_tenant,d.id,'access_changed','Acesso ao processo alterado',_input,auth.uid());
 RETURN jsonb_build_object('ok',true);
 END IF;

 IF _action='create' THEN
 IF coalesce(_input->>'request_key','')='' THEN RAISE EXCEPTION 'Identificador da solicitação ausente'; END IF;
 SELECT * INTO c FROM process_cases WHERE tenant_id=_tenant AND request_key=(_input->>'request_key')::uuid;
 IF FOUND THEN IF c.definition_id<>d.id THEN RAISE EXCEPTION 'Solicitação já utilizada'; END IF; RETURN to_jsonb(c); END IF;
 IF nullif(_input->>'deal_id','') IS NOT NULL THEN
 SELECT company_id,primary_contact_id INTO related_deal FROM deals WHERE tenant_id=_tenant AND id=(_input->>'deal_id')::uuid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Oportunidade não encontrada nesta empresa'; END IF;
 IF nullif(_input->>'company_id','') IS NULL AND related_deal.company_id IS NOT NULL THEN _input:=_input||jsonb_build_object('company_id',related_deal.company_id); END IF;
 IF nullif(_input->>'contact_id','') IS NULL AND related_deal.primary_contact_id IS NOT NULL THEN _input:=_input||jsonb_build_object('contact_id',related_deal.primary_contact_id); END IF;
 END IF;
 IF nullif(_input->>'owner_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=(_input->>'owner_id')::uuid AND status='active' AND role<>'vendedor') THEN RAISE EXCEPTION 'Responsável sem acesso operacional'; END IF;
 IF EXISTS(SELECT 1 FROM process_fields pf WHERE pf.definition_id=d.id AND pf.archived AND coalesce(_input->'values','{}') ? pf.key) THEN RAISE EXCEPTION 'Campos arquivados não podem ser usados em novos casos'; END IF;
 c.id:=gen_random_uuid();c.tenant_id:=_tenant;c.definition_id:=d.id;c.stage_key:=d.stages->0->>'key';c.values:=coalesce(_input->'values','{}');c.title:=trim(_input->>'title');
 missing:=process_missing(c,c.stage_key,true);IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Preencha os campos obrigatórios: %',array_to_string(missing,', '); END IF;
 PERFORM validate_process_values(d.id,c.values);
 INSERT INTO process_cases(id,tenant_id,definition_id,title,stage_key,values,company_id,contact_id,deal_id,owner_id,due_at,priority,request_key)
 VALUES(c.id,_tenant,d.id,c.title,c.stage_key,c.values,nullif(_input->>'company_id','')::uuid,nullif(_input->>'contact_id','')::uuid,nullif(_input->>'deal_id','')::uuid,coalesce(nullif(_input->>'owner_id','')::uuid,auth.uid()),nullif(_input->>'due_at','')::date,coalesce(_input->>'priority','media'),(_input->>'request_key')::uuid) RETURNING * INTO c;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id) VALUES(_tenant,d.id,c.id,'created','Caso criado',jsonb_build_object('values',c.values,'stage',c.stage_key,'company_id',c.company_id,'contact_id',c.contact_id,'deal_id',c.deal_id),auth.uid());
 RETURN to_jsonb(c);
 END IF;
 SELECT * INTO c FROM process_cases WHERE tenant_id=_tenant AND definition_id=d.id AND id=(_input->>'id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Caso não encontrado'; END IF;
 IF _action='save' THEN
 IF nullif(_input->>'owner_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=(_input->>'owner_id')::uuid AND status='active' AND role<>'vendedor') THEN RAISE EXCEPTION 'Responsável sem acesso operacional'; END IF;
 IF c.version IS DISTINCT FROM (_input->>'version')::integer THEN RAISE EXCEPTION 'Este caso foi alterado por outra pessoa. Recarregue antes de salvar'; END IF;
 IF _input ? 'values' AND EXISTS(SELECT 1 FROM process_fields pf WHERE pf.definition_id=d.id AND pf.archived AND (_input->'values'->pf.key) IS DISTINCT FROM (c.values->pf.key)) THEN RAISE EXCEPTION 'O valor de um campo arquivado deve ser preservado'; END IF;
 old_stage:=c.stage_key;c.values:=coalesce(_input->'values',c.values);c.stage_key:=coalesce(_input->>'stage_key',c.stage_key);
 PERFORM validate_process_values(d.id,c.values);
 SELECT s INTO st FROM jsonb_array_elements(d.stages) s WHERE s->>'key'=c.stage_key;
 IF st IS NULL THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
 IF c.stage_key<>old_stage THEN
 IF c.status<>'open' AND NOT process_access(_tenant,d.id,'decide') THEN RAISE EXCEPTION 'Somente revisores podem reabrir um caso concluído'; END IF;
 IF coalesce(st->>'result','open')<>'open' AND NOT process_access(_tenant,d.id,'decide') THEN RAISE EXCEPTION 'Somente revisores podem concluir ou decidir um caso'; END IF;
 missing:=process_missing(c,c.stage_key,false);IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Não é possível avançar. Pendências: %',array_to_string(missing,', '); END IF;
 END IF;
 IF c.status<>'open' AND c.stage_key=old_stage THEN RAISE EXCEPTION 'Reabra o caso antes de editar os dados de uma decisão'; END IF;
 UPDATE process_cases SET title=coalesce(nullif(trim(_input->>'title'),''),title),values=c.values,stage_key=c.stage_key,status=coalesce(st->>'result','open'),owner_id=CASE WHEN _input ? 'owner_id' THEN nullif(_input->>'owner_id','')::uuid ELSE owner_id END,due_at=CASE WHEN _input ? 'due_at' THEN nullif(_input->>'due_at','')::date ELSE due_at END,priority=coalesce(_input->>'priority',priority),version=version+1,updated_at=now() WHERE id=c.id RETURNING * INTO c;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id) VALUES(_tenant,d.id,c.id,CASE WHEN old_stage<>c.stage_key THEN 'stage_changed' ELSE 'updated' END,CASE WHEN old_stage<>c.stage_key THEN 'Etapa alterada' ELSE 'Dados atualizados' END,jsonb_build_object('from',old_stage,'to',c.stage_key,'version',c.version,'values',c.values),auth.uid());
 RETURN to_jsonb(c);
 ELSIF _action='task' THEN
 IF c.status<>'open' THEN RAISE EXCEPTION 'Caso concluído: reabra antes de alterar tarefas'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(_input->'required_stages','[]')) x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(d.stages) s WHERE s->>'key'=x)) THEN RAISE EXCEPTION 'Etapa da tarefa inválida'; END IF;
 IF coalesce(_input->>'task_id','')<>'' THEN UPDATE tasks SET done=(_input->>'done')::boolean WHERE tenant_id=_tenant AND process_case_id=c.id AND id=(_input->>'task_id')::uuid RETURNING id INTO new_id;
 ELSE
 IF length(trim(coalesce(_input->>'title',''))) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Título da tarefa inválido'; END IF;
 INSERT INTO tasks(tenant_id,process_case_id,deal_id,contact_id,title,assignee_id,due_at,required_stages) VALUES(_tenant,c.id,c.deal_id,c.contact_id,trim(_input->>'title'),auth.uid(),nullif(_input->>'due_at','')::timestamptz,ARRAY(SELECT jsonb_array_elements_text(coalesce(_input->'required_stages','[]')))) RETURNING id INTO new_id; END IF;
 IF new_id IS NULL THEN RAISE EXCEPTION 'Tarefa não encontrada'; END IF;
 UPDATE process_cases SET version=version+1,updated_at=now() WHERE id=c.id;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id) VALUES(_tenant,d.id,c.id,'task_changed','Tarefa alterada',jsonb_build_object('task_id',new_id,'done',_input->'done'),auth.uid());
 RETURN jsonb_build_object('id',new_id);
 ELSIF _action='note' THEN
 IF length(trim(coalesce(_input->>'body',''))) NOT BETWEEN 1 AND 10000 THEN RAISE EXCEPTION 'Anotação inválida'; END IF;
 INSERT INTO notes(tenant_id,process_case_id,deal_id,contact_id,body,author_id) VALUES(_tenant,c.id,c.deal_id,c.contact_id,trim(_input->>'body'),auth.uid()) RETURNING id INTO new_id;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id) VALUES(_tenant,d.id,c.id,'note_added','Anotação interna adicionada',jsonb_build_object('note_id',new_id),auth.uid());
 RETURN jsonb_build_object('id',new_id);
 ELSIF _action='document' THEN
 IF c.status<>'open' THEN RAISE EXCEPTION 'Caso concluído: reabra antes de anexar novos documentos'; END IF;
 IF NOT EXISTS(SELECT 1 FROM process_fields WHERE tenant_id=_tenant AND definition_id=d.id AND id=(_input->>'field_id')::uuid AND type='document' AND NOT archived) THEN RAISE EXCEPTION 'Campo de documento inválido'; END IF;
 IF _input->>'storage_path' NOT LIKE _tenant::text||'/'||c.id::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='process-documents' AND name=_input->>'storage_path') THEN RAISE EXCEPTION 'Arquivo privado não encontrado'; END IF;
 INSERT INTO process_documents(tenant_id,case_id,field_id,name,mime,size,storage_path,created_by) VALUES(_tenant,c.id,(_input->>'field_id')::uuid,_input->>'name',_input->>'mime',(_input->>'size')::integer,_input->>'storage_path',auth.uid()) RETURNING id INTO new_id;
 UPDATE process_cases SET version=version+1,updated_at=now() WHERE id=c.id;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id) VALUES(_tenant,d.id,c.id,'document_added','Nova versão de documento anexada',jsonb_build_object('document_id',new_id,'field_id',_input->>'field_id','name',_input->>'name'),auth.uid());
 RETURN jsonb_build_object('id',new_id);
 END IF;
 RAISE EXCEPTION 'Ação inválida';
END $$;
REVOKE ALL ON FUNCTION public.process_command(uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.process_command(uuid,uuid,text,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.validate_process_values(uuid,jsonb),public.process_missing(public.process_cases,text,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.protect_process_task_note() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE case_id uuid; BEGIN
 IF TG_OP='UPDATE' AND OLD.process_case_id IS NOT NULL AND NEW.process_case_id IS DISTINCT FROM OLD.process_case_id THEN RAISE EXCEPTION 'O vínculo com o processo não pode ser removido'; END IF;
 case_id:=NEW.process_case_id;
 IF case_id IS NOT NULL THEN
 PERFORM 1 FROM process_cases WHERE tenant_id=NEW.tenant_id AND id=case_id FOR UPDATE;
 IF NOT process_case_access(NEW.tenant_id,case_id,'edit') THEN RAISE EXCEPTION 'Sem permissão para este caso'; END IF;
 IF TG_TABLE_NAME='tasks' AND EXISTS(SELECT 1 FROM process_cases WHERE id=case_id AND status<>'open') THEN RAISE EXCEPTION 'Reabra o caso antes de editar tarefas'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_process_task BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.protect_process_task_note();
CREATE TRIGGER protect_process_note BEFORE INSERT OR UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION public.protect_process_task_note();
REVOKE ALL ON FUNCTION public.protect_process_task_note() FROM PUBLIC,anon,authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('process-documents','process-documents',false,10485760,ARRAY['application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
-- Upload/download only through authenticated server functions with explicit case access.
-- No broad authenticated Storage policy is created.

CREATE FUNCTION public.seed_process_definitions(_tenant uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
INSERT INTO process_definitions(tenant_id,kind,label,stages) VALUES(_tenant,'compliance','Compliance','[{"key":"analise_comercial","label":"Análise Comercial"},{"key":"novo","label":"Novo"},{"key":"analise","label":"Análise compliance"},{"key":"pendencia","label":"Pendência comercial"},{"key":"analise_final","label":"Análise final"},{"key":"aprovado","label":"Aprovado","result":"approved"},{"key":"negado","label":"Negado","result":"rejected"}]') ON CONFLICT(tenant_id,kind) DO NOTHING;
INSERT INTO process_definitions(tenant_id,kind,label,stages) VALUES(_tenant,'juridico','Jurídico','[{"key":"elaboracao","label":"Novo — Elaboração de contrato"},{"key":"revisao","label":"Revisão de contrato"},{"key":"apontamentos","label":"Apontamentos"},{"key":"ajustes","label":"Ajustes finais — contrato"},{"key":"assinatura","label":"Assinatura"},{"key":"assinado","label":"Assinado","result":"completed"},{"key":"desistencia","label":"Desistência","result":"cancelled"}]') ON CONFLICT(tenant_id,kind) DO NOTHING;
INSERT INTO process_definitions(tenant_id,kind,label,stages) VALUES(_tenant,'onboarding','Onboarding','[{"key":"kickoff","label":"Kickoff"},{"key":"implantacao","label":"Acompanhamento de implantação"},{"key":"homologacao","label":"Homologação"},{"key":"setup","label":"Setup de produto"},{"key":"viabilidade","label":"Viabilidade Técnica"},{"key":"concluido","label":"Concluído","result":"completed"},{"key":"stand_by","label":"Stand By"},{"key":"churn","label":"Churn","result":"cancelled"}]') ON CONFLICT(tenant_id,kind) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.seed_process_definitions(uuid) FROM PUBLIC,anon,authenticated;
SELECT public.seed_process_definitions(id) FROM public.tenants;
CREATE FUNCTION public.new_tenant_processes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.seed_process_definitions(NEW.id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.new_tenant_processes() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER seed_new_tenant_processes AFTER INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.new_tenant_processes();
