
CREATE TABLE public.ai_playbook (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'geral',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_playbook TO authenticated;
GRANT ALL ON public.ai_playbook TO service_role;

ALTER TABLE public.ai_playbook ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read playbook" ON public.ai_playbook
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated insert playbook" ON public.ai_playbook
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated update playbook" ON public.ai_playbook
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated delete playbook" ON public.ai_playbook
  FOR DELETE TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$
LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_ai_playbook_updated_at
  BEFORE UPDATE ON public.ai_playbook
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.whatsapp_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;

INSERT INTO public.ai_playbook (title, content, category) VALUES
('Tom de voz Azify', 'Tom consultivo, direto e amistoso. Sem jargão financeiro pesado. Sempre confirme o problema antes de propor solução.', 'tom'),
('Produto BaaS', 'Azify oferece BaaS (Banking as a Service) com PIX, TED, boletos, cartões, câmbio e liquidez. Foco em fintechs e empresas B2B no Brasil.', 'produto'),
('Próximo passo padrão', 'Sempre encerre com uma pergunta aberta ou proposta de call de 20 minutos para diagnosticar o caso.', 'cadencia');
