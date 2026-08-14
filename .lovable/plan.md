# Fotos de perfil, composer unificado, botões interativos e aniversários no grupo

## 1. Sincronizar fotos de perfil

Estado medido agora: 436 contatos na identidade canônica, **230 com foto** e apenas **1 com nome**. O job de auto-fill existe, mas processa no máximo 40 fotos por execução e só roda de hora em hora.

- Novo botão **"Sincronizar fotos"** (na aba Membros e no card de saúde do WhatsApp) que dispara um job dedicado de fotos: percorre os contatos sem `avatar_url`, busca a foto no WhatsApp e grava — em lotes, com relatório no final (`X fotos atualizadas de Y tentativas`).
- O job aceita `refresh` para reprocessar também contatos que já têm foto (troca de foto pelo contato).
- Aumentar o orçamento de fotos por execução do job automático e priorizar quem nunca teve tentativa.
- Fotos passam a ser gravadas também nas telas de grupo/membros a partir da tabela canônica, então uma vez sincronizado aparece em todos os lugares.

## 2. Composer único e completo (Novo disparo, aba Grupos e SDR)

Hoje o "Novo disparo" tem uma caixa simples (texto + URL de mídia) e o SDR tem outra caixa diferente. A aba do grupo tem o composer bom (IA, anexar, notícia, enquete).

Plano: promover o composer do grupo a **composer único** usado nos três lugares, com barra de ferramentas completa:

- **IA**: criar a partir de uma ideia, sugestões automáticas, gerar a partir de notícia.
- **Anexar**: imagem ou documento por upload (sem precisar colar URL) — a URL pública é gerada automaticamente.
- **Notícia / link**: prévia rica (título, descrição, thumb), inclusive YouTube.
- **Enquete**: pergunta + opções, enviada como enquete real no destino.
- **Botões** (novo, ver item 3).
- Caixa de texto maior (aprox. 220px) e contador de caracteres.

Onde entra:
- **Novo disparo (Grupos)**: substitui os campos de mensagem/mídia atuais; mantém seleção de grupos e agendamento (agora/agendar).
- **Aba do grupo**: passa a usar a mesma versão completa (ganha enquete/notícia/botões no mesmo menu).
- **SDR → disparos**: substitui a caixa atual; mantém objetivo para IA, `{nome}`, regras anti-spam e limites.

## 3. Caixa de mensagem de botões

Novo tipo de mensagem "Botões interativos" disponível no composer:

- Campo de texto da mensagem + até 3 botões (rótulo editável, ID gerado automaticamente).
- Prévia visual de como o WhatsApp mostra os botões.
- Envio via API de botões do WhatsApp para grupo, lead ou disparo em massa.
- Respostas dos botões chegam pelo webhook e ficam registradas no histórico da conversa.
- A IA pode sugerir a mensagem e os rótulos dos botões a partir de uma ideia.

## 4. Aniversário publicado no grupo do aniversariante

A rotina de aniversário já monta a mensagem por grupo em que o aniversariante participa e agenda às 8h (fuso São Paulo). Vou:

- Confirmar/ajustar para que o disparo vá para **todos** os grupos em que o aniversariante está (e nenhum outro), usando a lista canônica de participantes.
- Usar o primeiro nome resolvido (nome original do WhatsApp) e a foto quando disponível.
- Registrar no histórico de disparos com marcação "aniversário" para auditoria.

## Detalhes técnicos

- Novo `src/components/message-composer.tsx` estendido (props: `allowPoll`, `allowButtons`, `allowLink`, `allowDocument`, `variant`) + `src/components/composer-buttons-dialog.tsx` e `composer-poll-dialog.tsx`.
- `whatsapp_broadcasts` ganha colunas `kind` (`text|image|document|link|poll|buttons|birthday`) e `payload jsonb` (botões/enquete/link) via migração; `runDueBroadcastsImpl` passa a despachar por `kind` usando `sendButtons`/`sendPoll`/`sendLink`.
- `sdr-broadcasts.functions.ts`: `enqueueSdrBroadcast` aceita `kind` + `payload` (mesmo contrato do broadcast de grupos).
- Novo `syncProfilePhotos` (server fn + rota de hook) em `src/lib/contact-autofill.server.ts`, com limite configurável e relatório.
- Uploads de anexo continuam no bucket `message-attachments` com URL assinada longa.
