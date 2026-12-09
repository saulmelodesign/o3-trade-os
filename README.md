# O3 Trade OS

# O3 Trade Sales Hub




## Objetivo




Aplicativo de sales enablement que conecta vendedores, gestores e clientes em uma única plataforma, integrando WhatsApp (Z-API) e e-mail (Resend) para dar visibilidade ao vendedor sobre o comportamento do cliente e sugerir follow-ups no momento certo.




## Telas




### Autenticação




**Rota:** `/`




**Objetivo:** Autenticar usuário interno via SSO ou cliente via link mágico.




**Componentes:**




- **Botão Login Google**: Redireciona para autenticação SSO do Google.

- **Botão Login Microsoft**: Redireciona para autenticação SSO da Microsoft.

- **Input Link Mágico**: Envia link mágico para o e-mail do cliente.

- **Botão Entrar com Link**: Valida token do link e redireciona ao portal do cliente.




### Portal do Cliente




**Rota:** `/client-portal`




**Objetivo:** Oferecer ao cliente acesso às ferramentas de avaliação da O3 Trade com autonomia.




**Componentes:**




- **Página de Boas-Vindas**

- **Calculadora de Receita BaaS**: Abre a calculadora de receita BaaS com dados do deal.

- **Protótipo Internet Banking**: Abre o protótipo do internet banking.

- **Protótipo Pagamentos Internacionais**: Abre o protótipo de pagamentos internacionais.

- **Protótipo Backoffice**: Abre o protótipo do backoffice.

- **Biblioteca de Materiais**: Exibe lista de materiais disponíveis para download.

- **Botão Falar com Vendedor**: Abre WhatsApp direto com o vendedor.




### Workspace do Vendedor




**Rota:** `/workspace

`




**Objetivo:** Consolidar todas as informações e ações do vendedor para acelerar vendas.





**Componentes:**




- **Timeline Unificada**

- **Notificação em Tempo Real**: Exibe alerta quando cliente interage com ferramentas.

- **Status da Proposta**

- **Score de Engajamento (PQL)**

- **Fila de Prioridade do Dia**

- **Gerar Acesso do Cliente**: Cria link mágico e envia por e-mail.

- **Criar Proposta**: Abre editor de proposta com dados da calculadora.

- **Acesso aos Protótipos**: Apresenta protótipos interativos para clientes durante reuniões.




### Painel do Gestor




**Rota:** `/manager`




**Objetivo:** Dar visibilidade gerencial sobre desempenho do time e saúde do pipeline.




**Componentes:**




- **Funil de Engajamento**

- **Ranking de Vendedores**

- **Mapa de Calor de Atividade**

- **Alerta de Pipeline Frio**: Lista deals sem contato há 30+ dias.

- **Relatório Semanal**: Gera e envia relatório por e-mail/WhatsApp.

- **Auditoria de Acessos**: Exibe histórico de links gerados e revogados.




### Follow-up e IA




**Rota:** `/follow-up`




**Objetivo:** Automatizar e sugerir follow-ups baseados em comportamento do cliente e dados do CRM.




**Componentes:**




- **Alertas de Follow-up**

- **Sugestão de Mensagem IA**: Gera rascunho de mensagem contextualizado para o vendedor revisar.

- **Insights do Cliente**

- **Playbooks de Objeção**: Exibe respostas sugeridas para objeções comuns.

- **Enviar WhatsApp**: Envia mensagem via API oficial e registra no CRM.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/12b3cc87-37fe-4181-928b-c80463c534cd).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
