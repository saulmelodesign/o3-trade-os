# Aplicar as mudanças do novo MVP-Azify-2 no app

## O que mudou no MVP (comparado à versão anterior)
Comparei o arquivo novo com o MVP-Azify-2 anterior. A base visual (cores, fontes, cartões, menu) é a mesma que já apliquei. As mudanças novas estão em quatro pontos:

1. **Menu:** o item "Mensagens" saiu. Os modelos de mensagem passam a ficar dentro de SDR / disparos e E-mail. A ordem do menu também mudou: Relatórios vai para o fim.
2. **SDR / disparos — adicionar rápido:** um painel no topo com um único campo "Número com DDD ou nome do lead". Ele busca um lead que já existe ou cria um novo na hora.
   - Os escolhidos aparecem como "fichas" (nome, empresa, telefone) com um X para remover.
   - Há a caixa obrigatória "Autorização de contato registrada" quando o número é novo.
   - O botão "Criar campanha com selecionados" abre a campanha com essas pessoas já marcadas.
   - O mesmo campo aparece dentro do formulário da campanha. Ele fica escondido quando o público escolhido é "grupos".
3. **E-mail — editor em página própria:** criar e editar e-mail sai da janela e vira uma página (`/email/novo` e `/email/editar/:id`).
   - No topo há o caminho "E-mail › Novo e-mail".
   - O editor fica à esquerda e a prévia ao lado, fixa durante a rolagem. No celular, a prévia vai para baixo do editor.
   - Os botões são "Atualizar prévia", "Baixar HTML", "Voltar para e-mails" e "Salvar".
   - Se o rascunho não existir, aparece a mensagem "E-mail não encontrado".
4. **E-mail — modelo "Comunicado Azify":** um modelo com a marca Azify.
   - Ele tem cabeçalho azul, corpo, um destaque opcional (título e texto) e rodapé navy com assinatura, frase e site.
   - Na lista aparece um cartão com miniatura ilustrada e os botões Prévia e Usar modelo.
   - No topo da tela de E-mail entra o botão "Modelo Azify".
   - No editor, um campo "Layout" alterna entre "Essencial" e "Comunicado Azify" e mostra os campos de destaque e rodapé.

## O que será feito no app
- Menu: tirar "Mensagens" e seguir a nova ordem do MVP. O endereço /mensagens passa a levar para SDR / disparos, então links antigos continuam funcionando.
- SDR: painel de adicionar rápido, fichas, autorização obrigatória para número novo e "Criar campanha com selecionados". O mesmo campo também entra no formulário da campanha.
- E-mail: página dedicada para o editor, com caminho no topo, prévia fixa ao lado, Baixar HTML e estado de não encontrado.
- E-mail: layout "Comunicado Azify", com cartão de modelo, prévia e "Usar modelo".
- Revisão final no computador e no celular (largura de 710px, a que você está usando) das telas alteradas.

## O que não muda
- O modo teste do e-mail continua: envio real só depois de verificar o domínio.
- As regras de consentimento, a fila de envio e a checagem de permissão continuam as mesmas.
- Nada de login Microsoft.

## Detalhes técnicos
- Novas rotas: `src/routes/_authenticated/email.novo.tsx` e `email.editar.$id.tsx`. O editor sai de `email.tsx` e vira um componente compartilhado. A prévia continua num iframe isolado (`sandbox=""`).
- O layout `azify_notice` entra no render de `src/lib/email-core.ts`, com sanitização e variáveis permitidas como hoje. Campos: callout_title, callout_body, signature, footer_tagline, footer_url, guardados no corpo da versão do modelo, sem mudar o banco. O preset vai em `revenue-presets`/presets de e-mail com chave fixa. Testes cobrem o render e a sanitização do novo layout.
- SDR: uma nova função de servidor `findOrCreateSdrLead`, com checagem de tenant, normalização de telefone BR (com e sem o 9) e registro da autorização. A seleção vai para a campanha pela busca da URL (`?leads=`).
- `mensagens.tsx` vira um redirect para `/sdr`. Atualizar `shell.tsx`.
