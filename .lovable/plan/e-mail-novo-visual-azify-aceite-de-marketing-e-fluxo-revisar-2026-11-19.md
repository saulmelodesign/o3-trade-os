# E-mail: novo visual Azify, aceite de marketing e fluxo revisar → enviar/agendar

## 1. Visual dos e-mails (modelo "Um aviso para você")
- Todos os e-mails (marketing e operação) passam a usar o layout enviado: fundo #f4f6fc, cabeçalho azul #2859eb arredondado com o **logo Azify (SVG enviado, em branco)**, etiqueta, título, card branco do texto, bloco "Precisa de ajuda?", assinatura "Equipe Azify".
- Rodapé novo com ícones e links das redes do site azify.com:
  - Instagram: instagram.com/azifyglobal
  - LinkedIn: linkedin.com/company/azifyglobal
  - YouTube: youtube.com/@azifyglobal
  - X: x.com/azifyglobal
  - Site: azify.com
- O link de descadastro continua sempre no rodapé dos e-mails de marketing.
- A prévia ao lado do editor mostra exatamente esse visual.

## 2. Alternativa para o aceite de marketing
Hoje só recebe marketing quem tem aceite registrado; quase ninguém tem. Duas formas novas:
- **Pedir aceite por e-mail (confirmação dupla):** botão "Pedir aceite" na ficha do lead e em lote na tela de E-mail (para quem está "sem aceite"). Sai um e-mail curto de operação, no mesmo visual, com o botão "Quero receber novidades". Ao clicar, abre uma página pública de confirmação e o aceite fica registrado com data e origem "confirmação por e-mail". Cada pessoa recebe no máximo 1 pedido a cada 30 dias, e quem descadastrou nunca recebe.
- **Registrar aceite manual:** na ficha do lead, o operador marca "Autorizou receber e-mails" e escolhe como (formulário, reunião, WhatsApp, evento). Fica salvo quem registrou e quando.
- Na revisão do público aparece quantos estão "sem aceite", com atalho "Pedir aceite a essas pessoas".

## 3. Fluxo "Novo e-mail" em 3 passos
```text
1. Escrever  →  2. Revisar  →  3. Enviar agora | Agendar
```
- **Escrever:** assunto, conteúdo e destinatários (segmento ou leads escolhidos) numa página só.
- **Revisar:** prévia final do e-mail, assunto, remetente (noreply@os.azify.com), quantas pessoas recebem e quantas ficam fora e por quê (sem aceite, descadastrado, sem e-mail). Botão "Enviar teste para mim".
- **Enviar:** duas opções claras — "Enviar agora" ou "Agendar" (data e hora). Confirmação final com o número de pessoas.
- A lista de campanhas deixa de ter "Revisar público"/"Confirmar envio" soltos; rascunhos abrem direto no passo em que pararam.

## Detalhes técnicos
- Logo: subir o SVG via lovable-assets (URL absoluta servida pelo domínio publicado) usada no `<img>` do cabeçalho; versão branca gerada a partir do SVG (fill branco). Ícones sociais como imagens PNG pequenas também via assets (clientes de e-mail não exibem SVG).
- `renderSimpleEmail` em `email-core.ts` reescrito com o novo layout + `SOCIAL_LINKS`; teste garante links e descadastro presentes.
- Aceite: novo `purpose`/fonte em `contact_preferences` (status `opt_in`, `source`, `recorded_by`); token opaco de confirmação em nova tabela `email_optin_requests` (token, contact, expires, confirmed_at) com RLS por tenant; rota pública `/api/public/email/optin/$token` confirma sem confiar em ids do payload. Regra de 30 dias e bloqueio de descadastrado em `email-core.ts` com testes.
- Fluxo: `email.tsx` ganha wizard (estado do passo na URL), reaproveitando `createEmailCampaign`, `reviewEmailCampaign` e `confirmEmailCampaign` (já aceita `scheduledAt`); envio de teste via função nova restrita ao e-mail do próprio usuário.
