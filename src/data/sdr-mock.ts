// Mock data for the SDR (Sales Development Representative) workspace.
// All numbers are illustrative and used to populate dashboards.

export type Sentiment = "Positivo" | "Neutro" | "Negativo";

export interface Conversation {
  id: string;
  contactName: string;
  company: string;
  phone: string;
  lastMessage: string;
  lastMessageAt: string;
  unread: number;
  sentiment: Sentiment;
  stage: "Novo lead" | "Qualificado" | "Negociação" | "Pós-venda";
  score: number;
  responseTimeMin: number;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  from: "lead" | "sdr";
  text: string;
  at: string;
  sentiment?: Sentiment;
}

export interface Objection {
  text: string;
  count: number;
  trend: "up" | "down" | "flat";
  exampleClient: string;
}

export interface FAQ {
  question: string;
  asked: number;
  bestAnswer: string;
}

export interface HeatmapCell {
  day: string;
  hour: number;
  value: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  members: number;
  messages7d: number;
  activeMembers: number;
  sentiment: Sentiment;
  sentimentScore: number;
  topSender: string;
  healthScore: number;
  growth7d: number;
}

export interface GroupMember {
  name: string;
  messages: number;
  share: number;
  sentiment: Sentiment;
}

export interface KeywordCloud {
  term: string;
  weight: number;
  sentiment: Sentiment;
}

export const sdrKpis = {
  leadsGerados7d: 38,
  leadsGerados30d: 142,
  qualificadosMes: 41,
  taxaResposta: 0.86,
  tempoMedioResposta: "11 min",
  bestDay: "Terça-feira",
  bestHour: "10h – 11h",
  sentimentoGeral: "Positivo" as Sentiment,
  sentimentoScore: 0.78,
  conversasAtivas: 27,
};

export const responseHeatmap: HeatmapCell[] = (() => {
  const days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const peaks: Record<string, number[]> = {
    Seg: [9, 10, 14, 15],
    Ter: [10, 11, 15, 16],
    Qua: [9, 11, 14],
    Qui: [10, 16, 17],
    Sex: [9, 10, 14],
    Sáb: [11],
    Dom: [],
  };
  const cells: HeatmapCell[] = [];
  for (const day of days) {
    for (let h = 8; h <= 20; h++) {
      const base = peaks[day]?.includes(h) ? 0.7 : 0.15;
      const noise = ((h * 13 + day.charCodeAt(0)) % 7) / 30;
      cells.push({ day, hour: h, value: Math.min(1, base + noise) });
    }
  }
  return cells;
})();

export const conversations: Conversation[] = [
  {
    id: "wa1",
    contactName: "Marina Costa",
    company: "FinTech Brasil",
    phone: "5511999990001",
    lastMessage: "Faz sentido! Pode mandar a proposta revisada ainda hoje?",
    lastMessageAt: "há 4 min",
    unread: 2,
    sentiment: "Positivo",
    stage: "Negociação",
    score: 92,
    responseTimeMin: 6,
  },
  {
    id: "wa2",
    contactName: "Rafael Mendes",
    company: "Pago Já",
    phone: "5511999990002",
    lastMessage: "O preço ainda está acima do que projetamos para o Q3.",
    lastMessageAt: "há 28 min",
    unread: 1,
    sentiment: "Negativo",
    stage: "Negociação",
    score: 71,
    responseTimeMin: 14,
  },
  {
    id: "wa3",
    contactName: "Beatriz Lima",
    company: "Banco Onda",
    phone: "5511999990004",
    lastMessage: "Conseguem mandar o pacote de compliance hoje?",
    lastMessageAt: "há 1h",
    unread: 0,
    sentiment: "Neutro",
    stage: "Qualificado",
    score: 64,
    responseTimeMin: 22,
  },
  {
    id: "wa4",
    contactName: "Caio Tavares",
    company: "InvestNow",
    phone: "5511999990003",
    lastMessage: "Vou alinhar com o time técnico e te retorno.",
    lastMessageAt: "há 3h",
    unread: 0,
    sentiment: "Neutro",
    stage: "Qualificado",
    score: 58,
    responseTimeMin: 18,
  },
  {
    id: "wa5",
    contactName: "Sofia Andrade",
    company: "Cripto Hub",
    phone: "5511999990005",
    lastMessage: "Bacana! Vou estudar o material e te falo.",
    lastMessageAt: "ontem",
    unread: 0,
    sentiment: "Positivo",
    stage: "Novo lead",
    score: 45,
    responseTimeMin: 31,
  },
];

export const conversationMessages: ConversationMessage[] = [
  { id: "m1", conversationId: "wa1", from: "lead", text: "Oi! Recebi a proposta, valeu.", at: "ontem 16:02", sentiment: "Positivo" },
  { id: "m2", conversationId: "wa1", from: "sdr", text: "Disponha, Marina. Qualquer dúvida me chame.", at: "ontem 16:08" },
  { id: "m3", conversationId: "wa1", from: "lead", text: "Sobre a tarifa de PIX out, conseguem revisar?", at: "hoje 09:14", sentiment: "Neutro" },
  { id: "m4", conversationId: "wa1", from: "sdr", text: "Consigo sim — quanto vocês projetam de volume?", at: "hoje 09:20" },
  { id: "m5", conversationId: "wa1", from: "lead", text: "Faz sentido! Pode mandar a proposta revisada ainda hoje?", at: "agora", sentiment: "Positivo" },
];

export const topObjections: Objection[] = [
  { text: "Preço acima do orçamento", count: 14, trend: "up", exampleClient: "Pago Já" },
  { text: "Já temos um fornecedor", count: 9, trend: "flat", exampleClient: "Banco Onda" },
  { text: "Compliance precisa avaliar", count: 7, trend: "down", exampleClient: "InvestNow" },
  { text: "Time técnico sem bandwidth", count: 5, trend: "flat", exampleClient: "Cripto Hub" },
  { text: "Prazo de onboarding muito longo", count: 4, trend: "up", exampleClient: "FinTech Brasil" },
];

export const topFaqs: FAQ[] = [
  {
    question: "Quanto tempo leva o onboarding completo?",
    asked: 22,
    bestAnswer: "Onboarding típico em 14 dias úteis com Solutions Engineering apoiando os 2 primeiros sprints.",
  },
  {
    question: "Vocês atendem compliance do BACEN?",
    asked: 18,
    bestAnswer: "Sim — temos pacote BACEN + LGPD + ISO 27001 disponível no portal, com call opcional do CISO.",
  },
  {
    question: "Como funciona a tarifa de PIX out em volume?",
    asked: 15,
    bestAnswer: "Escalonado por faixa: até 50k/mês a R$ 0,12, acima reduz progressivamente. Calculadora BaaS mostra o ROI.",
  },
  {
    question: "Tem SLA contratual?",
    asked: 11,
    bestAnswer: "99,95% de disponibilidade com créditos automáticos se descumprido. Contrato padrão tem o anexo de SLA.",
  },
];

// ─── WhatsApp Groups (MyGroupMetrics-like) ────────────────────────────────

export const groups: GroupSummary[] = [
  {
    id: "g1",
    name: "Founders Fintech BR",
    members: 248,
    messages7d: 1820,
    activeMembers: 96,
    sentiment: "Positivo",
    sentimentScore: 0.71,
    topSender: "Marina Costa",
    healthScore: 88,
    growth7d: 12,
  },
  {
    id: "g2",
    name: "BaaS Talks — Líderes",
    members: 134,
    messages7d: 940,
    activeMembers: 52,
    sentiment: "Neutro",
    sentimentScore: 0.12,
    topSender: "Rafael Mendes",
    healthScore: 64,
    growth7d: -3,
  },
  {
    id: "g3",
    name: "Compliance & Risco PT/BR",
    members: 312,
    messages7d: 2410,
    activeMembers: 141,
    sentiment: "Positivo",
    sentimentScore: 0.58,
    topSender: "Beatriz Lima",
    healthScore: 81,
    growth7d: 8,
  },
  {
    id: "g4",
    name: "Cripto Hub — Operadores",
    members: 88,
    messages7d: 410,
    activeMembers: 22,
    sentiment: "Negativo",
    sentimentScore: -0.22,
    topSender: "Sofia Andrade",
    healthScore: 41,
    growth7d: -7,
  },
];

export const groupTopMembers: Record<string, GroupMember[]> = {
  g1: [
    { name: "Marina Costa", messages: 184, share: 10.1, sentiment: "Positivo" },
    { name: "João Pires", messages: 142, share: 7.8, sentiment: "Positivo" },
    { name: "Helena Sá", messages: 121, share: 6.7, sentiment: "Neutro" },
    { name: "Diego Pereira", messages: 98, share: 5.4, sentiment: "Positivo" },
    { name: "Ana Ribeiro", messages: 87, share: 4.8, sentiment: "Neutro" },
  ],
  g2: [
    { name: "Rafael Mendes", messages: 132, share: 14.0, sentiment: "Neutro" },
    { name: "Camila Souza", messages: 88, share: 9.4, sentiment: "Positivo" },
    { name: "Bruno Carvalho", messages: 71, share: 7.6, sentiment: "Neutro" },
    { name: "Elena Martins", messages: 54, share: 5.7, sentiment: "Negativo" },
  ],
  g3: [
    { name: "Beatriz Lima", messages: 211, share: 8.8, sentiment: "Positivo" },
    { name: "Pedro Antunes", messages: 168, share: 7.0, sentiment: "Positivo" },
    { name: "Letícia Rocha", messages: 144, share: 6.0, sentiment: "Neutro" },
  ],
  g4: [
    { name: "Sofia Andrade", messages: 88, share: 21.4, sentiment: "Negativo" },
    { name: "Marcos Vilar", messages: 51, share: 12.4, sentiment: "Neutro" },
    { name: "Júlia Prado", messages: 33, share: 8.0, sentiment: "Negativo" },
  ],
};

export const groupKeywords: Record<string, KeywordCloud[]> = {
  g1: [
    { term: "BaaS", weight: 38, sentiment: "Positivo" },
    { term: "PIX", weight: 31, sentiment: "Positivo" },
    { term: "onboarding", weight: 22, sentiment: "Neutro" },
    { term: "Azify", weight: 19, sentiment: "Positivo" },
    { term: "tarifa", weight: 14, sentiment: "Neutro" },
    { term: "compliance", weight: 12, sentiment: "Neutro" },
    { term: "concorrente X", weight: 7, sentiment: "Negativo" },
  ],
  g2: [
    { term: "preço", weight: 28, sentiment: "Negativo" },
    { term: "ROI", weight: 21, sentiment: "Neutro" },
    { term: "fornecedor", weight: 18, sentiment: "Neutro" },
    { term: "integração", weight: 14, sentiment: "Positivo" },
  ],
  g3: [
    { term: "BACEN", weight: 41, sentiment: "Neutro" },
    { term: "LGPD", weight: 33, sentiment: "Positivo" },
    { term: "auditoria", weight: 22, sentiment: "Neutro" },
    { term: "Azify", weight: 15, sentiment: "Positivo" },
  ],
  g4: [
    { term: "lentidão", weight: 19, sentiment: "Negativo" },
    { term: "suporte", weight: 17, sentiment: "Negativo" },
    { term: "cripto", weight: 14, sentiment: "Neutro" },
  ],
};

export const groupHeatmap: HeatmapCell[] = responseHeatmap.map((c) => ({
  ...c,
  value: Math.min(1, c.value * 0.9 + ((c.hour + c.day.length) % 5) / 12),
}));
