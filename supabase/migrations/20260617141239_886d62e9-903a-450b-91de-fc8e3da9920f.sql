
-- 1. Avatar URL para contatos
ALTER TABLE public.whatsapp_contact_aliases ADD COLUMN IF NOT EXISTS avatar_url text;

-- 2. Datas sazonais
CREATE TABLE IF NOT EXISTS public.seasonal_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month int NOT NULL CHECK (month BETWEEN 1 AND 12),
  day int NOT NULL CHECK (day BETWEEN 1 AND 31),
  label text NOT NULL,
  category text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.seasonal_dates TO anon, authenticated;
GRANT ALL ON public.seasonal_dates TO service_role;
ALTER TABLE public.seasonal_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "seasonal_dates readable to all" ON public.seasonal_dates FOR SELECT USING (true);

-- Seed datas BR
INSERT INTO public.seasonal_dates(month, day, label, category) VALUES
(1,1,'Confraternização Universal','Feriado'),
(1,9,'Dia do Astronauta','Curiosidade'),
(1,25,'Aniversário de São Paulo','Cidade'),
(2,2,'Dia de Iemanjá','Cultural'),
(2,14,'Dia dos Namorados (intl.)','Romance'),
(3,8,'Dia Internacional da Mulher','Inclusão'),
(3,15,'Dia do Consumidor','Vendas'),
(3,19,'Dia do Marceneiro','Profissão'),
(4,1,'Dia da Mentira','Humor'),
(4,7,'Dia Mundial da Saúde','Saúde'),
(4,19,'Dia dos Povos Indígenas','Cultural'),
(4,21,'Tiradentes','Feriado'),
(4,22,'Descobrimento do Brasil','História'),
(4,28,'Dia da Educação','Educação'),
(5,1,'Dia do Trabalho','Feriado'),
(5,11,'Dia das Mães (2º domingo, ref.)','Família'),
(5,28,'Dia da Hamburguer','Food'),
(6,5,'Dia do Meio Ambiente','Sustentabilidade'),
(6,12,'Dia dos Namorados','Romance'),
(6,24,'São João','Festas Juninas'),
(7,20,'Dia do Amigo','Relacional'),
(7,25,'Dia do Escritor','Cultura'),
(8,11,'Dia do Advogado','Profissão'),
(8,11,'Dia dos Pais (2º domingo, ref.)','Família'),
(8,22,'Dia do Folclore','Cultural'),
(8,25,'Dia do Soldado','Cívico'),
(9,5,'Dia da Amazônia','Sustentabilidade'),
(9,7,'Independência do Brasil','Feriado'),
(9,15,'Dia do Cliente','Vendas'),
(9,21,'Dia da Árvore','Sustentabilidade'),
(9,27,'Dia do Turismo','Turismo'),
(10,5,'Dia do Empreendedor','Negócios'),
(10,12,'Dia das Crianças / N. Sra. Aparecida','Feriado'),
(10,15,'Dia do Professor','Educação'),
(10,16,'Dia da Alimentação','Saúde'),
(10,28,'Dia do Servidor Público','Profissão'),
(10,31,'Halloween','Cultural'),
(11,2,'Finados','Feriado'),
(11,15,'Proclamação da República','Feriado'),
(11,19,'Dia da Bandeira','Cívico'),
(11,20,'Dia da Consciência Negra','Inclusão'),
(11,28,'Black Friday (ref.)','Vendas'),
(12,1,'Dia Mundial de Luta contra a AIDS','Saúde'),
(12,2,'Cyber Monday (ref.)','Vendas'),
(12,10,'Dia dos Direitos Humanos','Cívico'),
(12,24,'Véspera de Natal','Festas'),
(12,25,'Natal','Feriado'),
(12,31,'Réveillon','Festas')
ON CONFLICT DO NOTHING;

-- 3. Relatórios estratégicos
CREATE TABLE IF NOT EXISTS public.strategic_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_url text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('instagram','linkedin')),
  handle text,
  score numeric(3,1),
  dimensions jsonb NOT NULL DEFAULT '{}'::jsonb,
  analysis_md text,
  suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategic_reports TO authenticated;
GRANT ALL ON public.strategic_reports TO service_role;
ALTER TABLE public.strategic_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "strategic_reports owner all" ON public.strategic_reports FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS strategic_reports_user_idx ON public.strategic_reports(user_id, created_at DESC);
