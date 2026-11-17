# Corrigir erro ao selecionar conversa

## Causa (confirmada pelos registros de erro)
Ao trocar de conversa, o painel da conversa quebra com "destroy is not a function". A rolagem automática para a última mensagem devolve um valor (versões recentes do Chrome retornam uma Promise no scroll), e o React tenta usar esse valor como função de limpeza ao sair da conversa.

## Correção
- Em Conversas, ajustar o efeito de rolagem para não devolver nada (`useEffect(() => { end.current?.scrollIntoView(); }, ...)`).
- Procurar e corrigir o mesmo padrão (efeito de linha única que devolve `scrollIntoView`/scroll) em outras telas, como Comunidade e Suporte.
- Verificar no preview: abrir Conversas e alternar entre Saul, Carla e Lead de teste sem erro.
