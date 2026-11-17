# Conversas: corrigir link do contato, esconder grupos e captar formulários do site

## Resposta direta: formulários do site
Ainda **não**. Hoje o app só registra formulários das páginas criadas dentro dele (em Páginas e eventos). Formulários do site da Azify não chegam ao app. A parte 3 resolve isso, com rastreamento próprio no estilo do RD Station (sem integrar com o RD).

## 1. Erro ao clicar no nome da pessoa
- No painel lateral da conversa, o nome leva à ficha do lead. Contatos criados pelo WhatsApp não têm alguns dados que a ficha espera (empresa, endereço, telefone em formato diferente). Por isso a página quebra.
- Primeiro vou abrir a conversa de teste no preview e confirmar o erro exato. Depois corrijo a ficha para funcionar com contatos vindos do WhatsApp (sem empresa, sem endereço, só com o número).
- Contatos vindos do WhatsApp também passam a aparecer na lista de Leads com a origem "WhatsApp".

## 2. Conversas sem grupos
- A lista de Conversas mostra só conversas individuais (1:1). Grupos ficam apenas na aba Comunidade.
- O contador e a busca da tela também passam a ignorar grupos.

## 3. Captar formulários do site (rastreamento próprio, estilo RD Station)
- Em Configurações → Integrações aparece um pequeno código para colar no site da Azify.
- O código registra a visita (UTMs, origem, página) e captura qualquer formulário enviado no site: nome, e-mail, telefone, empresa e nome do formulário.
- Cada envio cria ou atualiza o lead. Leads repetidos (mesmo e-mail ou telefone) são juntados, sem duplicar.
- Cada conversão aparece na ficha do lead (com origem e histórico) e no Dashboard como "conversões por formulário".
- Endereço de recebimento com chave própria por empresa e limite contra abuso.

## Detalhes técnicos
- Link: confirmar via Playwright; ajustar `getLead`/`crm.leads.$id.tsx` para campos nulos (company, address, identities) e normalizar telefone.
- Filtro `is_group = false` na query de `conversations` em `conversas.tsx`.
- Nova rota `src/routes/api/public/revenue/forms/$secret.ts` (POST + OPTIONS/CORS, JSON validado com Zod), tenant resolvido só pelo secret; grava em `form_submissions` (source `site`) e reaproveita a deduplicação de contatos existente. Migração adiciona coluna de secret para formulários e campos de origem se faltarem. Script `public/azify-track.js` (captura submit + UTMs). Teste do mapeamento de campos do formulário em `revenue-core`.
