ALTER TABLE public.whatsapp_groups ADD COLUMN IF NOT EXISTS category text CHECK (category IN ('suporte','interno','vendas','gestores','externo'));

CREATE TABLE public.group_playbook_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('faq','problema','tom','termo','escalar')),
  title text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'sugerido' CHECK (status IN ('sugerido','aprovado','descartado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.group_playbook_items (group_id, status);

CREATE TABLE public.group_playbook_state (
  group_id text PRIMARY KEY,
  last_learned_at timestamptz,
  last_message_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.group_playbook_items TO service_role;
GRANT ALL ON public.group_playbook_state TO service_role;
GRANT SELECT ON public.group_playbook_items TO authenticated;
GRANT SELECT ON public.group_playbook_state TO authenticated;
ALTER TABLE public.group_playbook_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_playbook_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read playbook items" ON public.group_playbook_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth read playbook state" ON public.group_playbook_state FOR SELECT TO authenticated USING (true);