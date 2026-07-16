# Plano de correções e melhorias

## 1. YouTube: thumbnail na mensagem enviada
**Arquivos:** `src/lib/zapi.server.ts`, `src/lib/whatsapp.functions.ts`, `src/routes/_app.grupos.$groupId.tsx`

Hoje o composer só chama `sendWhatsappText`, então o WhatsApp gera (ou não) a prévia sozinho — em grupos essa prévia raramente aparece.

- Adicionar helper `sendLink(phone, { message, linkUrl, title, description, image, linkType })` mapeando para o endpoint Z-API `/send-link` (envia texto + card de link com thumb).
- Nova server-fn `sendWhatsappLink` em `whatsapp.functions.ts`.
- No composer do grupo (`onSend` de `_app.grupos.$groupId.tsx`): detectar link do YouTube com o mesmo regex já usado em `youtube-preview.tsx`. Se houver e não houver imagem anexada, chamar `sendWhatsappLink` com `image = https://img.youtube.com/vi/{id}/hqdefault.jpg`, `title = "YouTube"`, `linkUrl = https://youtube.com/watch?v={id}`, `message = text`. Se `sendLink` falhar (não suportado pela instância), fallback para `sendText`.

## 2. Enquete: "Enviar" não posta no grupo
**Arquivos:** `src/lib/group-ai.functions.ts`, `src/routes/_app.grupos.$groupId.tsx`

`postPollToGroup` hoje passa `groupId` direto para `sendPoll` sem normalização e devolve `raw` truncado; se a Z-API rejeita, o usuário só vê um toast "Falha" sem detalhes.

- Em `sendPoll` (`zapi.server.ts`): payload correto Z-API é `{ phone, poll: { name, options } }` em alguns builds — atualizar para o payload documentado (`phone`, `name`, `options`) mas também aceitar `pollMessage` como fallback quando `status !== 2xx` (dois formatos conhecidos).
- Em `postPollToGroup`: normalizar `groupId` (aceitar tanto `xxxxx-yyyy` quanto `xxxxx@g.us`), retornar `status`, `raw` completo e `errorMessage` extraído do JSON quando presente.
- No dialog de enquete: mostrar toast com o erro extraído (`r.errorMessage ?? r.raw`) para diagnóstico. Se `status === 200` mas `ok === false`, tratar como sucesso silencioso e invalidar o feed.

## 3. Participantes sem nome
**Arquivos:** `src/lib/community.functions.ts`, `src/lib/whatsapp-normalize.server.ts`, `src/lib/gcom.functions.ts`

Alguns membros ficam com fallback `+55…` porque nenhuma das fontes já lidas retornou nome.

Adicionar mais fontes ao `syncAllMemberNames` na ordem:
1. `getContactMetadata(phone)` → `pushname / notify / vname / short` (nova rota).
2. `senderName` mais recente em `whatsapp_messages` (já existe).
3. `getChatMetadata(phone)` → `name` (aliás por chat 1:1).
4. `getGroupMetadata(groupId).participants[]` → `name / short` (já existe).
5. Novo fallback: primeiro `body` de mensagem do próprio contato em `whatsapp_messages` quando começa por `"Meu nome é …"` / `"Sou …"` (regex simples, opcional/soft).

Todas passam por `stripTildePrefix` + `looksLikePlaceholder` antes de persistir em `whatsapp_contact_aliases`. Log de contagem por fonte no retorno para diagnóstico na UI de Membros.

## 4. SDR: cadastrar leads
**Arquivos:** migração nova, `src/lib/sdr-broadcasts.functions.ts`, `src/routes/_app.sdr.tsx`

Hoje `listSdrLeads` só devolve quem já apareceu em `whatsapp_messages`. Para prospecção externa é preciso poder cadastrar.

- Migração: tabela `public.sdr_leads` (`id uuid pk`, `phone text unique`, `name text`, `source text`, `notes text`, `tags text[]`, `created_by uuid`, `created_at timestamptz`). GRANT + RLS por `auth.uid()`.
- Nova server-fn `createSdrLead({ phone, name, source?, notes?, tags? })` — normaliza telefone, insere/upsert em `sdr_leads`, cria alias em `whatsapp_contact_aliases` se ainda não existir e retorna a linha.
- `listSdrLeads`: fazer UNION entre leads originados de conversa e `sdr_leads` (marcar `origin: "conversation" | "manual"`), respeitando os filtros.
- UI: botão "Cadastrar lead" no header da tabela abre `Dialog` com campos telefone, nome, origem, notas, tags; ao salvar, refetch da lista.

## 5. Chamada para ação → botão interativo
**Arquivos:** `src/components/create-with-ai-dialog.tsx`, `src/routes/_app.grupos.$groupId.tsx`, `src/lib/gcom.functions.ts`

Hoje o tipo "cta" gera só texto. Precisa gerar mensagem + 1-3 botões e enviar via Z-API `/send-button-list` (já implementado em `sendWhatsappButtons`).

- Em `generateCommunityMessage` (`gcom.functions.ts`): quando `tipo === "cta"`, alterar o prompt para responder JSON `{ "message": "...", "buttons": [{"label":"...","id":"..."}] }` (1-3 botões, labels ≤ 20 chars). Guardar a versão estruturada e devolver junto com `text` (representação textual usada como fallback e para exibir no dialog).
- `CreateWithAIDialog`: quando `tipo === "cta"` e a resposta traz `buttons`, mostrar preview editável do texto + lista de botões (label + id) com add/remove (máx 3). O `onAccept` do CTA passa `{ text, buttons }` em vez de string; assinatura atualizada para `(payload: string | { text: string; buttons: {id:string;label:string}[] })`.
- No route do grupo: quando `onAccept` recebe payload com `buttons`, em vez de anexar ao textarea, abrir um mini-dialog "Enviar como botão interativo" que chama `sendWhatsappButtons({ phone: groupId, message, buttons })`. Se o usuário preferir texto puro, mantém o comportamento antigo.
- No composer, seguir suportando só texto/imagem — a rota de CTA→botão fica no dialog para deixar explícito que é um envio especial.

## Detalhes técnicos

- Z-API `/send-link`: `POST /send-link` body `{ phone, message, image, linkUrl, title, description, linkType?: "large" | "small" }`.
- Z-API enquete: já usa `/send-poll`; formato validado é `{ phone, name, options }` mas algumas instâncias exigem `{ phone, poll: { name, options } }`. Implementar retry no segundo formato quando o primeiro devolver 4xx.
- Migração `sdr_leads`: `CREATE TABLE` + `GRANT SELECT,INSERT,UPDATE,DELETE ON public.sdr_leads TO authenticated`, `GRANT ALL ... TO service_role`, RLS `auth.uid() = created_by`.
- Nada muda no `_authenticated` gate; todas as server-fns novas usam `requireSupabaseAuth`.

## Validação

- Enviar mensagem contendo `https://youtu.be/xxxx` no grupo → verificar no WhatsApp que aparece card com thumb.
- Clicar em "Enquete → Enviar" e conferir toast com detalhe do erro se falhar, ou aparição da enquete no grupo.
- Executar "Sincronizar nomes" em Membros e verificar que contagem de nomes atualizados é > 0 e que os `+55...` diminuem.
- SDR → "Cadastrar lead" cria e lista imediatamente.
- Criar com IA → "Chamada para ação" → confirmar botões → enviar → verificar botões interativos no grupo.
