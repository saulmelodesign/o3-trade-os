BEGIN;
ALTER TABLE public.process_definitions DROP CONSTRAINT IF EXISTS process_definitions_tenant_id_kind_key;
-- Existing tenant bootstrap must no longer depend on the removed unique constraint.
DO $migration$ DECLARE body text; BEGIN
 body:=pg_get_functiondef('public.seed_process_definitions(uuid)'::regprocedure);
 body:=replace(body,'ON CONFLICT(tenant_id,kind) DO NOTHING','ON CONFLICT DO NOTHING');
 body:=replace(body,'BEGIN','BEGIN IF EXISTS(SELECT 1 FROM public.process_definitions WHERE tenant_id=_tenant) THEN RETURN; END IF;');
 EXECUTE body;
END $migration$;
CREATE TABLE public.process_case_links(
 tenant_id uuid NOT NULL,source_id uuid NOT NULL,target_id uuid NOT NULL,
 created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,source_id,target_id),CHECK(source_id<target_id),
 FOREIGN KEY(tenant_id,source_id) REFERENCES public.process_cases(tenant_id,id),
 FOREIGN KEY(tenant_id,target_id) REFERENCES public.process_cases(tenant_id,id));
ALTER TABLE public.process_case_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY case_links_read ON public.process_case_links FOR SELECT TO authenticated
 USING(public.process_case_access(tenant_id,source_id) AND public.process_case_access(tenant_id,target_id));
GRANT SELECT ON public.process_case_links TO authenticated;
GRANT ALL ON public.process_case_links TO service_role;
CREATE FUNCTION public.operations_manage(_tenant uuid,_action text,_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d process_definitions;c process_cases;other process_cases;new_id uuid;lo uuid;hi uuid;
BEGIN
 IF NOT is_tenant_member(_tenant) OR is_seller(_tenant) THEN RAISE EXCEPTION 'Sem acesso a Operações'; END IF;
 IF _action IN ('pipeline_create','pipeline_rename') THEN
 IF NOT has_tenant_role(_tenant,ARRAY['admin','gestor']::tenant_role[]) THEN RAISE EXCEPTION 'Somente administradores e gestores configuram pipelines'; END IF;
 IF length(trim(coalesce(_input->>'label',''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Informe o nome do pipeline'; END IF;
 IF _action='pipeline_create' THEN
 IF coalesce(_input->>'kind','') NOT IN ('compliance','juridico','onboarding') THEN RAISE EXCEPTION 'Tipo inválido'; END IF;
 INSERT INTO process_definitions(tenant_id,kind,label,stages) VALUES(_tenant,_input->>'kind',trim(_input->>'label'),'[{"key":"entrada","label":"Entrada"},{"key":"andamento","label":"Em andamento"},{"key":"concluido","label":"Concluído","result":"completed"}]') RETURNING id INTO new_id;
 ELSE
 UPDATE process_definitions SET label=trim(_input->>'label'),version=version+1 WHERE tenant_id=_tenant AND id=(_input->>'id')::uuid RETURNING id INTO new_id;
 IF new_id IS NULL THEN RAISE EXCEPTION 'Pipeline não encontrado'; END IF;
 END IF;
 INSERT INTO process_events(tenant_id,definition_id,kind,description,actor_id) VALUES(_tenant,new_id,_action,'Pipeline configurado',auth.uid());
 RETURN jsonb_build_object('id',new_id);
 END IF;
 IF _action IN ('link','unlink') THEN
 SELECT * INTO c FROM process_cases WHERE tenant_id=_tenant AND id=(_input->>'id')::uuid;
 SELECT * INTO other FROM process_cases WHERE tenant_id=_tenant AND id=(_input->>'target_id')::uuid;
 IF c.id IS NULL OR other.id IS NULL OR c.id=other.id OR NOT process_case_access(_tenant,c.id,'edit') OR NOT process_case_access(_tenant,other.id) THEN RAISE EXCEPTION 'Vínculo inválido ou sem permissão'; END IF;
 lo:=least(c.id,other.id);hi:=greatest(c.id,other.id);
 IF _action='link' THEN
 INSERT INTO process_case_links(tenant_id,source_id,target_id,created_by) VALUES(_tenant,lo,hi,auth.uid()) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',true); END IF;
 ELSE
 DELETE FROM process_case_links WHERE tenant_id=_tenant AND source_id=lo AND target_id=hi;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',true); END IF;
 END IF;
 INSERT INTO process_events(tenant_id,definition_id,case_id,kind,description,data,actor_id)
 VALUES(_tenant,c.definition_id,c.id,_action,CASE WHEN _action='link' THEN 'Card associado' ELSE 'Associação removida' END,jsonb_build_object('target_id',other.id,'title',other.title),auth.uid()),
 (_tenant,other.definition_id,other.id,_action,CASE WHEN _action='link' THEN 'Card associado' ELSE 'Associação removida' END,jsonb_build_object('target_id',c.id,'title',c.title),auth.uid());
 RETURN jsonb_build_object('ok',true);
 END IF;
 RAISE EXCEPTION 'Ação inválida';
END $$;
REVOKE ALL ON FUNCTION public.operations_manage(uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.operations_manage(uuid,text,jsonb) TO authenticated;
COMMIT;
