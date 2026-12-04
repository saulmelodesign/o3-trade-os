// Propriedades do CRM no modelo do HubSpot: catálogo dos campos da planilha "Importação AzifyOS v1",
// tipos, validação e formatação. Valores de campos personalizados são guardados como lista de textos
// (um item para campos simples) em crm_select_values; campos "nativos" ficam nas colunas do registro.

export type CrmEntity = "contact" | "company" | "deal";
export type PropertyType =
  | "text" | "textarea" | "number" | "currency" | "date" | "datetime" | "boolean"
  | "phone" | "email" | "url" | "cnpj" | "select" | "multiselect";

export const PROPERTY_TYPES: { key: PropertyType; label: string }[] = [
  { key: "text", label: "Texto de linha única" },
  { key: "textarea", label: "Texto de várias linhas" },
  { key: "number", label: "Número" },
  { key: "currency", label: "Moeda (R$)" },
  { key: "date", label: "Seletor de data" },
  { key: "datetime", label: "Data e hora" },
  { key: "boolean", label: "Única caixa de seleção (sim/não)" },
  { key: "phone", label: "Número de telefone" },
  { key: "email", label: "E-mail" },
  { key: "url", label: "URL" },
  { key: "cnpj", label: "CNPJ" },
  { key: "select", label: "Seleção de menu suspenso" },
  { key: "multiselect", label: "Várias caixas de seleção" },
];

export const ENTITY_LABEL: Record<CrmEntity, { one: string; many: string; about: string }> = {
  contact: { one: "Contato", many: "Contatos", about: "Sobre esse contato" },
  company: { one: "Empresa", many: "Empresas", about: "Sobre esta empresa" },
  deal: { one: "Negócio", many: "Negócios", about: "Sobre este negócio" },
};

export type PresetProperty = {
  entity: CrmEntity;
  key: string;
  label: string;
  type: PropertyType;
  group: string;
  options?: string[];
  /** Nome da coluna na exportação do HubSpot (para o importador). */
  hubspot?: string;
  /** Texto de ajuda (o banco limita o rótulo a 120 caracteres). */
  description?: string;
  readOnly?: boolean;
  /** Etapas (por nome) em que o campo é exigido para o negócio entrar. */
  requiredIn?: string[];
};

// ---------- listas da planilha ----------
export const OPT = {
  origem: ["Outbound", "Inbound", "Parcerias", "Eventos", "Network", "Ação LaaS", "Webinar"],
  outbound: ["BaaS - Concorrentes", "BaaS - Lookalike - Concorrente", "Assessoria Juridica Fintechs", "Febraban Visitantes", "Lookalike Pipeline", "Crédito"],
  segmento: ["Agro", "ERP", "Fintechs e bancos", "Gateway de pagamentos", "Importadores", "Indústria", "Mercado de digitais", "OTC / Cross Boarder", "Outro", "PSAV - Exchange", "PSAV - Intermediador", "Retail", "Transportadoras / Logistica", "Turismo", "Real State"],
  produtos: ["Banking Core | BaaS - Conta e Pix", "Cartão Pré-pago", "Cartão Pós-pago", "My Experience| App Mobile & App Web", "Pagamentos Internacionais", "Gateway de Pagamentos", "Gateway para Exchange", "Pagamento de Contas", "Pix", "Crédito", "Seguros", "Emissão de Boletos", "Wealth & Virtual Assets - Liquidity Engine", "Wealth & Virtual Assets - Tokenização/RWA", "Wealth & Virtual Assets - Investment as a Service", "Wealth & Virtual Assets - Cripto as a Service", "Pagamentos 55"],
  motivoPerdido: ["Não possui fit", "Compliance", "Perdeu o interesse", "Parou de responder", "Limitação de produto", "Fora do timing", "Fechou com concorrente", "No - show", "Budget", "Impedimentos de compliance", "Proposta não aprovada"],
  motivoDesq: ["Ghosting", "Solicitou errado o contato", "Fora do timming", "Não possuímos o produto", "Não possui Fit", "Segmento proibido", "Perdeu o interesse", "Outro"],
  faturamento: ["Até 1 milhão", "1 a 10 milhões", "10 a 25 milhões", "25 a 100 milhões", "100 a 300 milhões", "Acima de 300 milhões"],
  statusLead: ["Novo", "Prospecção", "Qualificando", "Open Deal", "Desqualificado", "Impossível contactar", "Telefone incorreto", "Reconversão (negócio aberto)", "Reconversão", "Oportunidade 55"],
  cargoAtual: ["C-level", "Diretor ou VP", "Gerente", "Coordenador ou Supervisor", "Analista ou especialista"],
  evento: ["Febraban Tech", "Febraban Visitantes", "O Despertar do Banqueiro", "Money 2020", "APAS", "Trade Connection", "Lançamento Parceria Mastercard"],
  parceiro: ["Finscale", "Gisele Favaretto (Bekin)", "Diletta Solutions", "Fintech Center", "MBLabs", "B2B IPY Tecnologia", "Bank For All", "Outro (new)"],
  baseJuridica: ["Consentimento fornecido livremente do contato"],
  contato: ["Cliente", "Parceiro"],
} as const;

/** Fase do ciclo de vida: chave guardada em contacts.lifecycle → rótulo da planilha. */
export const LIFECYCLE: { key: string; label: string }[] = [
  { key: "lead", label: "Lead" },
  { key: "mql", label: "Marketing Qualified Lead" },
  { key: "sales_qualified_lead", label: "Sales Qualified Lead" },
  { key: "oportunidade", label: "Opportunity" },
  { key: "cliente", label: "Customer" },
  { key: "evangelista", label: "Evangelist" },
  { key: "sql", label: "SQL" },
  { key: "perdido", label: "Perdido" },
];
const LIFECYCLE_ALIASES: Record<string, string> = { oportunidade: "oportunidade", opportunity: "oportunidade", customer: "cliente", cliente: "cliente", evangelist: "evangelista", lead: "lead", sql: "sql", "sales qualified lead": "sales_qualified_lead", "marketing qualified lead": "mql", mql: "mql", perdido: "perdido" };
export function lifecycleKey(v: string | null | undefined) {
  if (!v) return null;
  const n = fold(v);
  return LIFECYCLE_ALIASES[n] ?? LIFECYCLE.find((x) => fold(x.label) === n || x.key === n)?.key ?? null;
}

// ---------- catálogo (planilha "Importação AzifyOS v1") ----------
const G = {
  cQual: "Qualificação", cProd: "Produtos", cConv: "Conversão", cHub: "Importação do HubSpot",
  dAbout: "Sobre este negócio", dQual: "Qualificação", dProj: "Projeções", dComp: "Compliance e contrato", dLost: "Perda e retorno", dDates: "Datas das etapas", dHub: "Importação do HubSpot",
  eAbout: "Sobre esta empresa", eHub: "Importação do HubSpot",
};

export const PRESET_PROPERTIES: PresetProperty[] = [
  // Contatos (campos que não têm coluna própria)
  { entity: "contact", key: "status_do_lead", label: "Status do lead", type: "select", group: "Sobre esse contato", options: [...OPT.statusLead], hubspot: "Status do lead" },
  { entity: "contact", key: "origem_do_lead", label: "Origem do Lead", type: "select", group: "Sobre esse contato", options: [...OPT.origem], hubspot: "Origem do lead" },
  { entity: "contact", key: "sobrenome", label: "Sobrenome", type: "text", group: "Sobre esse contato", hubspot: "Sobrenome" },
  { entity: "contact", key: "nome_da_empresa", label: "Nome da empresa", type: "text", group: "Sobre esse contato", hubspot: "Nome da empresa" },
  { entity: "contact", key: "segmentos", label: "Segmentos", type: "select", group: "Sobre esse contato", options: [...OPT.segmento], hubspot: "Segmento" },
  { entity: "contact", key: "cargo_atual", label: "Cargo atual", type: "select", group: G.cQual, options: [...OPT.cargoAtual], hubspot: "Cargo atual" },
  { entity: "contact", key: "faturamento_anual_estimado", label: "Faturamento anual estimado", type: "select", group: G.cQual, options: [...OPT.faturamento], hubspot: "Faturamento Anual Estimado" },
  { entity: "contact", key: "contato", label: "Contato", type: "select", group: G.cQual, options: [...OPT.contato], hubspot: "Contato" },
  { entity: "contact", key: "adequacao_pontuacao_q1_26", label: "Adequação de Pontuação de leadQ1/26", type: "number", group: G.cQual, hubspot: "Adequação de Pontuação de leadQ1/26" },
  { entity: "contact", key: "motivo_de_desqualificacao", label: "Motivo de desqualificação", type: "select", group: G.cQual, options: [...OPT.motivoDesq], hubspot: "Motivo de desqualificado" },
  { entity: "contact", key: "desqualificado", label: "Desqualificado", type: "textarea", group: G.cQual, hubspot: "Desqualificado" },
  { entity: "contact", key: "no_show", label: "No-show", type: "boolean", group: G.cQual, hubspot: "No - show" },
  { entity: "contact", key: "conte_sobre_operacao", label: "Conte pra gente mais sobre sua operação, prazos, ou que você espera integrar", type: "textarea", group: G.cQual, hubspot: "Conte para a gente mais sobre sua operação, prazos, ou o que você espera integrar." },
  { entity: "contact", key: "produto_de_interesse", label: "Produto de interesse", type: "multiselect", group: G.cProd, options: [...OPT.produtos], hubspot: "Produto de interesse" },
  { entity: "contact", key: "outbound_lista", label: "Outbound Lista", type: "select", group: G.cConv, options: [...OPT.outbound], hubspot: "Outbound Lista" },
  { entity: "contact", key: "qual_parceiro_indicou", label: "Qual parceiro indicou", type: "select", group: G.cConv, options: [...OPT.parceiro], hubspot: "Qual parceiro indicou" },
  { entity: "contact", key: "conversao_de_resgate", label: "Conversão de Resgate", type: "boolean", group: G.cConv, hubspot: "Conversão de Resgate" },
  { entity: "contact", key: "inscrito_fluxo_perdidos", label: "Inscrito em fluxo de perdidos", type: "date", group: G.cConv, hubspot: "Inscrito em Fluxo de Perdidos" },
  { entity: "contact", key: "base_juridica", label: "Base jurídica para processar os dados do contato", type: "select", group: G.cConv, options: [...OPT.baseJuridica], hubspot: "Base jurídica para processar os dados do contato" },
  { entity: "contact", key: "negocios_associados", label: "Negócios Associados", type: "number", group: G.cHub, readOnly: true, hubspot: "Negócios associados" },
  { entity: "contact", key: "hs_associated_company_primary", label: "Associated Company (Primary)", type: "text", group: G.cHub, readOnly: true, hubspot: "Associated Company (Primary)" },
  { entity: "contact", key: "hs_associated_company_ids_primary", label: "Associated Company IDs (Primary)", type: "text", group: G.cHub, readOnly: true, hubspot: "Associated Company IDs (Primary)" },
  { entity: "contact", key: "hs_associated_task_ids", label: "Associated Task IDs", type: "text", group: G.cHub, readOnly: true, hubspot: "Associated Task IDs" },
  { entity: "contact", key: "hs_associated_deal_ids", label: "Associated Deal IDs", type: "text", group: G.cHub, readOnly: true, hubspot: "Associated Deal IDs" },

  // Negócios
  { entity: "deal", key: "produtos_de_interesse", label: "Produtos de Interesse", type: "multiselect", group: G.dAbout, options: [...OPT.produtos], hubspot: "Produto de interesse" },
  { entity: "deal", key: "produto_booked", label: "Produto Booked", type: "multiselect", group: G.dAbout, options: [...OPT.produtos], hubspot: "Produto Booked", requiredIn: ["Contrato Assinado"] },
  { entity: "deal", key: "acv", label: "ACV", type: "currency", group: G.dAbout, hubspot: "ACV" },
  { entity: "deal", key: "ltv", label: "LTV", type: "currency", group: G.dAbout, hubspot: "LTV" },
  { entity: "deal", key: "segmento", label: "Segmento", type: "multiselect", group: G.dAbout, options: [...OPT.segmento], hubspot: "Segmento" },
  { entity: "deal", key: "evento", label: "Evento", type: "select", group: G.dAbout, options: [...OPT.evento], hubspot: "Evento" },
  { entity: "deal", key: "oportunidade_qualificada", label: "Oportunidade qualificada?", type: "boolean", group: G.dQual, hubspot: "Oportunidade qualificada?" },
  { entity: "deal", key: "pontos_qualificacao", label: "Pontos positivos ou negativos da qualificação", type: "textarea", group: G.dQual, hubspot: "Pontos positivos ou negativos da qualificação" },
  { entity: "deal", key: "contexto_modelo_negocio", label: "Contexto do modelo de negócio", type: "textarea", group: G.dQual, hubspot: "Contexto do modelo de negócio" },
  { entity: "deal", key: "no_show", label: "No-show", type: "boolean", group: G.dQual, hubspot: "No - Show" },
  { entity: "deal", key: "assunto_negociacao", label: "Assunto levantado na negociação  (preço, produto, concorrente, etc)", type: "textarea", group: G.dQual, hubspot: "Assunto levantado na negociação  (preço, produto, concorrente, etc)" },
  { entity: "deal", key: "objecoes", label: "Objeções", type: "textarea", group: G.dQual, hubspot: "Objeções" },
  { entity: "deal", key: "nao_atendemos_produto", label: "O que não conseguimos atender de produto?", type: "textarea", group: G.dQual, hubspot: "O que não conseguimos atender de produto?" },
  { entity: "deal", key: "projecao_contas_pf", label: "Projeção de contas PF (n° previsto de 12m)", type: "currency", group: G.dProj, hubspot: "Projeção de contas PF (n° previsto de 12m)" },
  { entity: "deal", key: "projecao_contas_pj", label: "Projeção de contas PJ (n° previsto de 12m)", type: "currency", group: G.dProj, hubspot: "Projeção de contas PJ (n° previsto de 12m)" },
  { entity: "deal", key: "projecao_tpv_mensal", label: "Projeção de TPV mensal", type: "currency", group: G.dProj, hubspot: "Projeção de TPV mensal" },
  { entity: "deal", key: "quantidade_pix_mensal", label: "Quantidade de Pix mensal", type: "number", group: G.dProj, hubspot: "Quantidade de Pix mensal" },
  { entity: "deal", key: "estimativa_volume_operacional", label: "Estimativa de volume operacional (contas PF/PJ e transações, 12 meses)", description: "Apresentar a estimativa de volume operacional esperado, contemplando: número de contas a serem abertas (PF e PJ) e volume de transações financeiras, incluindo a projeção de crescimento da operação nos primeiros 12 meses", type: "textarea", group: G.dProj, hubspot: "Apresentar a estimativa de volume operacional esperado, contemplando: número de contas a serem abertas (PF e PJ) e volume de transações financeiras, incluindo a projeção de crescimento da operação nos primeiros 12 meses", requiredIn: ["Compliance"] },
  { entity: "deal", key: "cnpj_financeiro", label: "CNPJ Financeiro", type: "cnpj", group: G.dComp, hubspot: "CNPJ Financeiro", requiredIn: ["Compliance"] },
  { entity: "deal", key: "razao_social", label: "Razão Social", type: "text", group: G.dComp, hubspot: "Razão Social", requiredIn: ["Compliance"] },
  { entity: "deal", key: "nome_responsavel_financeiro", label: "Nome do responsável financeiro", type: "text", group: G.dComp, hubspot: "Nome do responsável pelo financeiro", requiredIn: ["Contrato"] },
  { entity: "deal", key: "whatsapp_responsavel_financeiro", label: "Número de Whatsapp - Responsável financeiro", type: "phone", group: G.dComp, hubspot: "Número de telefone do(a) responsável pelo financeiro (WhatsApp)", requiredIn: ["Contrato"] },
  { entity: "deal", key: "motivo_perdido_detalhado", label: "Motivo de Perdido detalhado", type: "textarea", group: G.dLost, hubspot: "Motivo de perdido detalhada", requiredIn: ["Lost"] },
  { entity: "deal", key: "data_novo_contato", label: "Qual data para novo contato", type: "date", group: G.dLost, hubspot: "Qual data para novo contato?" },
  { entity: "deal", key: "data_entrada_mql", label: "Data de entrada em MQL", type: "date", group: G.dDates, hubspot: "Data de entrada em MQL" },
  { entity: "deal", key: "hs_associated_contact", label: "Associated Contact", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Contact" },
  { entity: "deal", key: "hs_associated_company", label: "Associated Company", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Company" },
  { entity: "deal", key: "hs_associated_tickets", label: "Associated Tickets", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Ticket" },
  { entity: "deal", key: "hs_associated_contact_ids", label: "Associated Contact ID", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Contact IDs" },
  { entity: "deal", key: "hs_associated_company_id_primary", label: "Associated Company ID (Primary)", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Company IDs (Primary)" },
  { entity: "deal", key: "hs_associated_ticket_ids", label: "Associated Tickets ID", type: "text", group: G.dHub, readOnly: true, hubspot: "Associated Ticket IDs" },

  // Empresas
  { entity: "company", key: "capital_social", label: "Empresa: capital social", type: "currency", group: G.eAbout, hubspot: "Empresa: Capital social" },
  { entity: "company", key: "origem_do_lead", label: "Origem do lead", type: "select", group: G.eAbout, options: [...OPT.origem], hubspot: "Origem do lead [Empresa]" },
  { entity: "company", key: "outbound_lista", label: "Outbound Lista", type: "select", group: G.eAbout, options: [...OPT.outbound], hubspot: "Outbound Lista" },
  { entity: "company", key: "hs_associated_contact", label: "Associated contact", type: "text", group: G.eHub, readOnly: true, hubspot: "Associated Contact" },
  { entity: "company", key: "hs_contact_with_primary", label: "Contact with Primary Company", type: "text", group: G.eHub, readOnly: true, hubspot: "Contact with Primary Company" },
  { entity: "company", key: "hs_deal_ids_primary", label: "Deal with Primary Company IDs", type: "text", group: G.eHub, readOnly: true, hubspot: "Deal with Primary Company IDs" },
  { entity: "company", key: "hs_contact_ids_primary", label: "Contact with Primary Company IDs", type: "text", group: G.eHub, readOnly: true, hubspot: "Contact with Primary Company IDs" },
  { entity: "company", key: "hs_ticket_ids", label: "Associated Ticket IDs", type: "text", group: G.eHub, readOnly: true, hubspot: "Associated Ticket IDs" },
];

/** Versão do catálogo: sobe quando entram campos ou opções novas (o servidor completa sem duplicar). */
export const PRESET_VERSION = 1;

// ---------- campos nativos (colunas do registro) mostrados no mesmo painel ----------
export type NativeProperty = { key: string; label: string; type: PropertyType | "owner" | "stage" | "lifecycle"; group: string; readOnly?: boolean; options?: string[]; hubspot?: string };

export const NATIVE_PROPERTIES: Record<CrmEntity, NativeProperty[]> = {
  contact: [
    { key: "name", label: "Nome", type: "text", group: "Sobre esse contato", hubspot: "Nome" },
    { key: "email", label: "E-mail", type: "email", group: "Sobre esse contato", hubspot: "E-mail" },
    { key: "phone", label: "Número de Telefone", type: "phone", group: "Sobre esse contato", hubspot: "Número de telefone" },
    { key: "whatsapp", label: "Número de Telefone Whatsapp", type: "phone", group: "Sobre esse contato", hubspot: "Número de telefone do WhatsApp" },
    { key: "role", label: "Cargo", type: "text", group: "Sobre esse contato", hubspot: "Cargo" },
    { key: "lifecycle", label: "Fase do ciclo de vida", type: "lifecycle", group: "Sobre esse contato", hubspot: "Fase do ciclo de vida" },
    { key: "owner_id", label: "Proprietário do contato", type: "owner", group: "Sobre esse contato", hubspot: "Proprietário do contato" },
    { key: "score", label: "Pontuação de Leads", type: "number", group: G.cQual, hubspot: "Pontuação de leads" },
    { key: "opted_out", label: "Cancelou assinatura de emails", type: "boolean", group: G.cConv, hubspot: "Cancelou a assinatura de todos os e-mails" },
    { key: "source_first", label: "Fonte do registro", type: "text", group: G.cConv, readOnly: true },
    { key: "hubspot_id", label: "ID do Registro", type: "text", group: G.cHub, readOnly: true, hubspot: "ID do registro" },
    { key: "created_at", label: "Data de Criação", type: "datetime", group: G.cHub, readOnly: true, hubspot: "Data de criação" },
  ],
  company: [
    { key: "name", label: "Nome da empresa", type: "text", group: G.eAbout, hubspot: "Nome da empresa" },
    { key: "domain", label: "URL do site", type: "url", group: G.eAbout, hubspot: "URL do site" },
    { key: "segment", label: "Segmento", type: "select", group: G.eAbout, options: [...OPT.segmento], hubspot: "Segmento" },
    { key: "cnpj", label: "CNPJ", type: "cnpj", group: G.eAbout, hubspot: "CNPJ" },
    { key: "legal_name", label: "Empresa: razão social", type: "text", group: G.eAbout, hubspot: "Empresa: Razão social" },
    { key: "city", label: "Cidade", type: "text", group: G.eAbout, hubspot: "Cidade" },
    { key: "state", label: "Estado/Região", type: "text", group: G.eAbout, hubspot: "Estado/Região" },
    { key: "employees", label: "Número de funcionários", type: "number", group: G.eAbout, hubspot: "Número de funcionários" },
    { key: "description", label: "Descrição", type: "textarea", group: G.eAbout, hubspot: "Descrição" },
    { key: "hubspot_id", label: "ID do registro", type: "text", group: G.eHub, readOnly: true, hubspot: "ID do registro" },
    { key: "created_at", label: "Data de Criação", type: "datetime", group: G.eHub, readOnly: true, hubspot: "Data de criação" },
  ],
  deal: [
    { key: "title", label: "Nome do Negócio", type: "text", group: G.dAbout, hubspot: "Nome do negócio" },
    { key: "stage_id", label: "Etapa", type: "stage", group: G.dAbout, hubspot: "Etapa do negócio" },
    { key: "mrr_amount", label: "Valor", type: "currency", group: G.dAbout, hubspot: "Valor" },
    { key: "setup_amount", label: "Setup", type: "currency", group: G.dAbout, hubspot: "Setup" },
    { key: "expected_close_at", label: "Data de Fechamento", type: "date", group: G.dAbout, hubspot: "Data de fechamento" },
    { key: "owner_id", label: "Proprietário do Negócio", type: "owner", group: G.dAbout, hubspot: "Proprietário do negócio" },
    { key: "source", label: "Origem do Lead", type: "select", group: G.dAbout, options: [...OPT.origem], hubspot: "Origem do lead" },
    { key: "loss_reason", label: "Motivo de Perdido", type: "select", group: G.dLost, options: [...OPT.motivoPerdido], hubspot: "Motivo de perdido" },
    { key: "hubspot_id", label: "ID do Registro Hubspot", type: "text", group: G.dHub, readOnly: true, hubspot: "ID do registro" },
    { key: "created_at", label: "Data de Criação", type: "datetime", group: G.dHub, readOnly: true, hubspot: "Data de criação" },
  ],
};

/** Ordem dos grupos no painel, como os cartões do HubSpot. */
export const GROUP_ORDER: Record<CrmEntity, string[]> = {
  contact: ["Sobre esse contato", G.cQual, G.cProd, G.cConv, G.cHub],
  company: [G.eAbout, G.eHub],
  deal: [G.dAbout, G.dQual, G.dProj, G.dComp, G.dLost, G.dDates, G.dHub],
};

// ---------- valores ----------
export function fold(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Chave interna estável a partir de um rótulo. */
export function slugKey(label: string) {
  const s = fold(label).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 63);
  return /^[a-z]/.test(s) ? s : `campo_${s}`.slice(0, 63);
}

export function onlyDigits(v: string) { return v.replace(/\D/g, ""); }

export function validCnpj(v: string) {
  const d = onlyDigits(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = w.reduce((a, x, i) => a + x * Number(d[i]), 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

export function parseNumberBR(v: string): number | null {
  let s = v.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^-?\d+,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Data de planilha ("2026-11-18 17:30:00", "18/11/2026", serial do Excel) → AAAA-MM-DD. */
export function parseDateLoose(v: string | number | Date): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number") { if (v < 20000 || v > 80000) return null; return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10); }
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** Data e hora de planilha (hora de São Paulo quando sem fuso) → ISO. */
export function parseDateTimeLoose(v: string | number | Date): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === "number") { const d = parseDateLoose(v); return d ? new Date(`${d}T00:00:00-03:00`).toISOString() : null; }
  const s = v.trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) return new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4] ?? "00"}-03:00`).toISOString();
  const d = parseDateLoose(s);
  if (d) return new Date(`${d}T00:00:00-03:00`).toISOString();
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function normalizePhoneBR(v: string) {
  let d = onlyDigits(v);
  if (!d) return null;
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 10 && d.length <= 15 ? `+${d}` : null;
}

/** Acha a opção pela grafia (ignora acento, caixa e espaços duplos). */
export function matchOption(options: readonly string[], v: string) {
  const n = fold(v);
  return options.find((o) => fold(o) === n) ?? null;
}

export type FieldDef = { label: string; type: PropertyType; options?: { internal_name: string; label: string; archived?: boolean }[] };

/**
 * Valida e normaliza um valor digitado ou importado. Devolve a lista a gravar
 * ([] = vazio) ou lança erro com mensagem para o usuário.
 */
export function cleanPropertyValue(f: FieldDef, raw: unknown, opts: { lenient?: boolean } = {}): string[] {
  const list = (Array.isArray(raw) ? raw : raw == null ? [] : [raw]).map((x) => (x instanceof Date ? x.toISOString() : String(x))).map((x) => x.trim()).filter(Boolean);
  if (!list.length) return [];
  const one = list[0];
  const bad = (msg: string): never => { throw new Error(`${f.label}: ${msg}`); };
  switch (f.type) {
    case "text": return [one.slice(0, 1000)];
    case "textarea": return [list.join("\n").slice(0, 20000)];
    case "number": case "currency": { const n = parseNumberBR(one); if (n === null) bad("informe um número"); return [String(n)]; }
    case "date": { const d = parseDateLoose(one); if (!d) bad("data inválida"); return [d!]; }
    case "datetime": { const d = parseDateTimeLoose(one); if (!d) bad("data e hora inválidas"); return [d!]; }
    case "boolean": { const n = fold(one); if (["true", "sim", "s", "1", "yes", "verdadeiro"].includes(n)) return ["true"]; if (["false", "nao", "n", "0", "no", "falso"].includes(n)) return ["false"]; return bad("use sim ou não"); }
    case "phone": { const p = normalizePhoneBR(one); if (!p) bad("telefone inválido"); return [p!]; }
    case "email": { const e = one.toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) bad("e-mail inválido"); return [e]; }
    case "url": return [one.replace(/\s/g, "").slice(0, 500)];
    case "cnpj": { const d = onlyDigits(one); if (d.length !== 14 || (!opts.lenient && !validCnpj(d))) bad("CNPJ inválido"); return [d]; }
    case "select": case "multiselect": {
      const parts = f.type === "multiselect" ? list.flatMap((x) => x.split(";")).map((x) => x.trim()).filter(Boolean) : [one];
      const out: string[] = [];
      for (const p of parts) {
        const hit = f.options?.find((o) => o.internal_name === p) ?? f.options?.find((o) => fold(o.label) === fold(p) || fold(o.internal_name) === fold(p));
        if (!hit) bad(`opção "${p}" não existe`);
        if (!out.includes(hit!.internal_name)) out.push(hit!.internal_name);
      }
      if (f.type === "select" && out.length > 1) bad("escolha uma opção");
      return out;
    }
  }
}

export function formatCnpj(d: string) {
  const x = onlyDigits(d);
  return x.length === 14 ? `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}` : d;
}

/** Texto de exibição de um valor gravado. */
export function displayPropertyValue(f: FieldDef, value: string[] | null | undefined): string {
  if (!value?.length) return "--";
  const v = value[0];
  switch (f.type) {
    case "currency": return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
    case "number": return Number(v).toLocaleString("pt-BR");
    case "date": return new Date(`${v}T12:00:00`).toLocaleDateString("pt-BR");
    case "datetime": return new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
    case "boolean": return v === "true" ? "Sim" : "Não";
    case "cnpj": return formatCnpj(v);
    case "select": case "multiselect": return value.map((x) => f.options?.find((o) => o.internal_name === x)?.label ?? x).join("; ");
    default: return value.join("; ");
  }
}

/** UF a partir do nome por extenso (HubSpot exporta "Sao Paulo", "Rio Grande do Sul"…). */
const UF: Record<string, string> = { acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF", "espirito santo": "ES", goias: "GO", maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA", paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR", "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO" };
export function ufFrom(v: string | null | undefined) {
  if (!v) return null;
  const s = v.trim();
  if (/^[A-Za-z]{2}$/.test(s) && Object.values(UF).includes(s.toUpperCase())) return s.toUpperCase();
  return UF[fold(s)] ?? null;
}

/** Domínio limpo a partir de uma URL ("https://www.banj.com.br/x" → "banj.com.br"). */
export function domainFrom(v: string | null | undefined) {
  if (!v) return null;
  const s = v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : null;
}

/** Campos exigidos para entrar numa etapa que ainda estão vazios. */
export function missingForStage(
  fields: { id: string; label: string; required_stage_ids: string[]; archived: boolean }[],
  values: Record<string, string[] | undefined>,
  stageId: string,
) {
  return fields.filter((f) => !f.archived && f.required_stage_ids.includes(stageId) && !(values[f.id]?.length));
}
