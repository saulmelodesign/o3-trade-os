# Conversas: corrigir link do contato, esconder grupos e captar formulários do site

## Resposta direta: formulários do site / RD Station
Ainda **não**. Hoje o app só registra formulários das páginas criadas dentro dele (em Páginas e eventos). Formulários do site da Azify e do RD Station não chegam ao app. A parte 3 abaixo resolve isso.

## 1. Erro ao clicar no nome da pessoa
- No painel lateral da conversa, o nome leva à ficha do lead. Contatos criados pelo WhatsApp não têm alguns dados que a ficha espera (empresa, endereço, telefone em formato diferente). Por isso a página quebra.
- Primeiro vou abrir a conversa de teste no preview e confirmar o erro exato. Depois corrijo a ficha para funcionar com contatos vindos do WhatsApp (sem empresa, sem endereço, só com o número).
- Contatos vindos do WhatsApp também passam a aparecer na lista de Leads com a origem "WhatsApp".

## 2. Conversas sem grupos
- A lista de Conversas mostra só conversas individuais (1:1). Grupos ficam apenas na aba Comunidade.
- O contador e a busca da tela também passam a ignorar grupos.

## 3. Captar formulários do site e do RD Station
- **Endereço de recebimento** por empresa, com chave secreta própria (mesmo cuidado do WhatsApp).
- **RD Station**: em Configurações → Integrações aparece o endereço para colar no webhook de conversão do RD Station. Cada conversão cria ou atualiza o lead (nome, e-mail, telefone, empresa), guarda a conversão e a origem (UTM, nome do formulário).
- **Site próprio**: um pequeno código para colar no site. Ele envia os formulários enviados e as UTMs da visita.
- Leads repetidos (mesmo e-mail ou telefone) são juntados, sem duplicar.
- Cada conversão aparece na ficha do lead e entra no Dashboard como "conversões por formulário".

## Detalhes técnicos
- Link: confirmar via Playwright; ajustar `getLead`/`crm.leads.$id.tsx` para campos nulos (company, address, identities) e normalizar telefone.
- Filtro `is_group = false` na query de `conversations` em `conversas.tsx`.
- Nova rota `src/routes/api/public/revenue/forms/$secret.ts` (POST, aceita payload RD Station e JSON genérico), tenant resolvido só pelo secret; grava em `form_submissions` (source `rdstation`/`site`) e reaproveita a deduplicação de contatos existente. Migração adiciona coluna de secret para formulários e campos de origem se faltarem. Teste para mapeamento do payload RD Station em `revenue-core`.
