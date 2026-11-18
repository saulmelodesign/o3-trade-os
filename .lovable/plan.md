# Próximo lote: tudo o que falta da Atualização Consolidada (exceto login Microsoft)

## 0. Criar usuário com senha automática
- Em Configurações → Usuários, "Novo usuário" pede só nome, e-mail e papel. A senha provisória é gerada pelo sistema.
- A senha aparece uma única vez, numa janela com o botão "Copiar". Ela não é guardada em lugar nenhum: o administrador repassa por um canal seguro.
- Botão "Gerar nova senha" para cada usuário, que substitui a senha anterior e mostra a nova uma vez.
- Nenhum e-mail é enviado, então não depende do domínio. É uma chamada simples ao servidor, sem custo extra.

## 1. Dados de contato (base para o e-mail)
- Preferências por canal (e-mail, WhatsApp) e por finalidade (marketing, operação), com aceite ou recusa, origem e data da evidência.
- O aceite das landing pages passa a gravar essas preferências.
- Vínculo pessoa ↔ empresa, com contato principal.

## 2. E-mail nativo (Resend)
- Item "E-mail" no menu, com três abas: Modelos, Campanhas e Envios.
- Editor simples:
  - imagem do topo (link https, com descrição), título, texto, botão e rodapé
  - prévia no computador e no celular
  - modo HTML com variáveis permitidas e prévia isolada, sem scripts
- Modelos com versões. Modelos de e-mail nunca aparecem no compositor de WhatsApp.
- Campanhas:
  - escolha do público, rascunho e revisão
  - a revisão mostra quantos podem receber e quantos ficam de fora (sem aceite, descadastrados, devolvidos)
  - agendamento, confirmação, progresso e falhas por pessoa
- Descadastro com link próprio por pessoa, sem expor o cadastro.
- Status vindos do Resend (entregue, devolvido, reclamação, clique), com a assinatura verificada. Devolução e reclamação bloqueiam novos envios.
- E-mails de operação com regras fixas, sem IA: inscrição, material, reunião confirmada, remarcada ou cancelada, lembrete e ticket.
- Na ficha do lead, sugestões de e-mail com o motivo e a origem. A sugestão cria um rascunho e nunca dispara sozinha.
- Até verificar o domínio azify.com, só sai o envio de teste. Os demais ficam bloqueados com o motivo visível. Nada é trocado silenciosamente pelo endereço de teste.

## 3. Suporte: grupo de WhatsApp + e-mail
- O ticket junta grupo, conversa privada e thread de e-mail.
- Na tela: assunto, empresa ou lead (ou "pendente"), responsável, prioridade, status, SLA e histórico.
- Criar ticket a partir de uma mensagem do grupo.
- Toda resposta exige escolher o destino: grupo, conversa privada ou e-mail.
- Anotações internas ficam numa área separada e nunca saem.
- O e-mail privado nunca é repassado ao grupo.
- Receber e-mails de suporte depende de um subdomínio (ex.: suporte.azify.com) configurado no Resend. A tela já fica pronta e mostra o que falta configurar.

## 4. Detalhes
- Previsão declarada pelo vendedor no forecast (valor, data e autor).
- Comunidade revisada em três colunas (grupos, conversa, insights), conforme o MVP.

## Fora deste lote
- Login com Microsoft (pedido seu).
- Domínio próprio para landing pages.

## Testes
- A senha gerada é forte, aparece uma vez e não é guardada.
- Elegibilidade de marketing: sem aceite, descadastrado, devolução e reclamação ficam fora; e-mail de operação não pode levar promoção.
- Descadastro com link válido e inválido.
- Webhook do Resend com assinatura inválida é rejeitado; o mesmo evento repetido não duplica.
- Anotação interna nunca aparece como mensagem; resposta sem destino é recusada.
- Uma empresa não lê dados de outra.

## Detalhes técnicos
- Senha automática:
  - gerada no servidor com `crypto.getRandomValues` (14 caracteres, sem caracteres ambíguos)
  - `createTeamUser` passa a gerar a senha e devolvê-la uma vez; nova função `resetTeamPassword` usa a API administrativa de autenticação
  - só administrador do tenant
- Tabelas novas, todas com tenant_id, GRANT, RLS e bloqueio para vendedor:
  - `contact_preferences`, `company_contacts`
  - `email_templates` + `email_template_versions` (ou o canal 'email' em `message_templates`, se encaixar)
  - `email_campaigns` + `email_recipients` (idempotência por campanha+destinatário)
  - `email_suppressions`, `email_events` (único por id de evento do provedor)
  - `ticket_links` (ticket ↔ conversa/thread), `ticket_notes` (internas)
  - `forecast_submissions`
- Envio pelo outbox existente, com canal email e adaptador Resend no servidor.
- Rotas públicas: `/api/public/email/webhook` (verificação svix com segredo pedido ao usuário) e `/api/public/email/unsubscribe/$token`.
- Regras puras em `src/lib/email-core.ts` (elegibilidade, sanitização, variáveis), com testes.
