# Ajuste de escopo — Azify OS (18/11/2026)

Tudo em um lote, sem tocar no número central da Gabi, sem envios reais, sem publicar.

## 1. Agenda simples com convite (.ics)
- A Gabi combina data, horário, duração e responsável na conversa; só após confirmação explícita grava o mesmo agendamento já usado pelo CRM (fuso São Paulo, início/fim em UTC).
- Botão **Agendar / Enviar convite** também no painel da conversa. Conflitos só avisados como "conflito local"; nunca diz que um horário externo está livre.
- Arquivo .ics gerado por regras de código: UID fixo por agendamento, SEQUENCE por versão, METHOD:PUBLISH, sem organizador/RSVP inventados, escape e quebra de linha corretos, bloqueio de injeção.
- Página leve por link opaco com validade: dados essenciais, **Baixar .ics** e links "Adicionar no Google/Outlook". Sem dados privados na URL; link de reunião só se informado.
- Envio individual ao cliente e ao vendedor: WhatsApp (resumo + link) pela fila existente; e-mail com botão e .ics, mas **bloqueado com motivo** para qualquer endereço que não seja o de teste (regra atual do Resend). Status por destinatário/canal independentes.
- Idempotência por agendamento+versão+destinatário+canal+tipo. Remarcar/cancelar sobe a versão, invalida lembretes antigos e avisa que calendários já importados podem precisar de atualização manual. Agendamentos antigos não são reenviados.
- Nenhuma conexão Microsoft/Google/Teams.

## 2. Vendedor: só Conversas + Meu WhatsApp
- Papel vendedor entra direto em /conversas; demais módulos somem do menu e, por link direto, voltam para Conversas com aviso. Admin/master mantém tudo; papéis de atendimento/marketing/suporte não mudam.
- **Meu WhatsApp** dentro de Conversas: número, estado real da conexão, gerar/atualizar QR (vindo da Z-API, renovação limitada), reconectar e desconectar (com confirmação). Sem QR falso.
- Cada conexão de WhatsApp pertence a um vendedor; a mesma instância não pode ir para dois. O servidor descobre a conexão pela sessão — o vendedor nunca escolhe IDs. Só o master atribui instâncias. Sem instância: aparece "Instância não atribuída — peça ao master"; nada é comprado e a conexão da Gabi nunca é usada como atalho.
- Regras no servidor e no banco (listagem, mensagens, envio, QR/status, anexos, busca, tempo real): vendedor A não vê B nem o histórico da Gabi. Mensagens recebidas, IA e envios são resolvidos pela conexão do webhook.
- Credenciais da instância nunca vão para a tela, registros ou chat.

## 3. Número central e Gabi
- Número e webhook atuais preservados, marcados como conexão central da empresa (não atribuível a vendedor).
- Identidade "Gabi" nas respostas do número central; transferência para humano pausa a automação com resumo. Gabi desligada nos números de vendedor por padrão.

## Detalhes técnicos
- Migração incremental: em `channel_connections`/integrações adicionar `owner_membership_id` (único), `is_central`; em `conversations` vínculo `channel_connection_id`; em `appointments` `version`, `public_token`, `token_expires_at`, `status`; tabela de entregas do convite reaproveitando o outbox (action_key = idempotência). Índices tenant+owner+conexão.
- Função `can_access_conversation` usada em RLS e re-checada nos server functions; webhook resolve tenant+conexão pelo segredo da URL de cada instância.
- `src/lib/ics.ts` puro com testes; rota pública `/convite/$token` + `/api/public/convite/$token.ics`.
- Guard de rota no layout autenticado por papel.
- Testes Vitest (mocks, dados fictícios) para os itens (a)–(h) do documento; checagem de compilação e prévia desktop/mobile.

## Fora deste lote / pendências
- Vendedores precisam ter instância Z-API atribuída pelo master e ler o QR no próprio celular — não dá para testar o QR real sem eles.
- E-mail a clientes reais só após verificar o domínio azify.com.
