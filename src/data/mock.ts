export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  avatar?: string;
  dealValue: number;
  stage: string;
  score: number;
  lastActivity: string;
}

export interface Activity {
  id: string;
  clientId: string;
  type: "view" | "calc" | "download" | "email" | "call" | "meeting" | "proposal" | "whatsapp";
  title: string;
  description: string;
  timestamp: string;
  source: "client" | "crm";
}

export interface Deal {
  id: string;
  clientName: string;
  company: string;
  value: number;
  stage: "Prospect" | "Qualificação" | "Proposta" | "Negociação" | "Fechamento";
  score: number;
  daysInStage: number;
  lastTouch: string;
  proposalStatus: "Rascunho" | "Enviada" | "Visualizada" | "Aceita" | "Recusada";
}

export interface Alert {
  id: string;
  clientName: string;
  company: string;
  reason: string;
  priority: "alta" | "média" | "baixa";
  signal: string;
  dealValue: number;
  suggestedAction: string;
  phone: string;
}

export interface SellerRank {
  id: string;
  name: string;
  initials: string;
  deals: number;
  closed: number;
  revenue: number;
  conversion: number;
}

export const clients: Client[] = [
  { id: "c1", name: "Marina Costa", company: "FinTech Brasil", email: "marina@fintechbr.com", dealValue: 480000, stage: "Negociação", score: 92, lastActivity: "há 12 min" },
  { id: "c2", name: "Rafael Mendes", company: "Pago Já", email: "rafael@pagoja.com", dealValue: 320000, stage: "Proposta", score: 78, lastActivity: "há 2h" },
  { id: "c3", name: "Beatriz Lima", company: "Banco Onda", email: "bia@bancoonda.com", dealValue: 1200000, stage: "Qualificação", score: 64, lastActivity: "ontem" },
  { id: "c4", name: "Caio Tavares", company: "InvestNow", email: "caio@investnow.com", dealValue: 210000, stage: "Proposta", score: 71, lastActivity: "há 3h" },
  { id: "c5", name: "Sofia Andrade", company: "Cripto Hub", email: "sofia@criptohub.io", dealValue: 95000, stage: "Prospect", score: 45, lastActivity: "há 4 dias" },
];

export const deals: Deal[] = [
  { id: "d1", clientName: "Marina Costa", company: "FinTech Brasil", value: 480000, stage: "Negociação", score: 92, daysInStage: 4, lastTouch: "há 12 min", proposalStatus: "Visualizada" },
  { id: "d2", clientName: "Rafael Mendes", company: "Pago Já", value: 320000, stage: "Proposta", score: 78, daysInStage: 7, lastTouch: "há 2h", proposalStatus: "Enviada" },
  { id: "d3", clientName: "Caio Tavares", company: "InvestNow", value: 210000, stage: "Proposta", score: 71, daysInStage: 3, lastTouch: "há 3h", proposalStatus: "Rascunho" },
  { id: "d4", clientName: "Beatriz Lima", company: "Banco Onda", value: 1200000, stage: "Qualificação", score: 64, daysInStage: 12, lastTouch: "ontem", proposalStatus: "Rascunho" },
  { id: "d5", clientName: "Sofia Andrade", company: "Cripto Hub", value: 95000, stage: "Prospect", score: 45, daysInStage: 18, lastTouch: "há 4 dias", proposalStatus: "Rascunho" },
];

export const activities: Activity[] = [
  { id: "a1", clientId: "c1", type: "calc", title: "Calculadora BaaS aberta", description: "Marina simulou receita de R$ 480k/ano", timestamp: "há 12 min", source: "client" },
  { id: "a2", clientId: "c1", type: "view", title: "Protótipo Internet Banking visualizado", description: "Sessão de 14 min — explorou 8 telas", timestamp: "há 28 min", source: "client" },
  { id: "a3", clientId: "c2", type: "download", title: "Material baixado", description: "Whitepaper Compliance BaaS.pdf", timestamp: "há 2h", source: "client" },
  { id: "a4", clientId: "c1", type: "email", title: "Proposta enviada", description: "Proposta v2 enviada por e-mail", timestamp: "há 1 dia", source: "crm" },
  { id: "a5", clientId: "c3", type: "meeting", title: "Reunião realizada", description: "Discovery com time técnico", timestamp: "ontem", source: "crm" },
  { id: "a6", clientId: "c4", type: "view", title: "Protótipo Pagamentos Int. visualizado", description: "3 sessões nas últimas 24h", timestamp: "há 3h", source: "client" },
  { id: "a7", clientId: "c2", type: "whatsapp", title: "Mensagem WhatsApp", description: "Confirmou reunião de quinta", timestamp: "há 4h", source: "crm" },
];

export const alerts: Alert[] = [
  { id: "al1", clientName: "Marina Costa", company: "FinTech Brasil", reason: "Visualizou proposta 3x nas últimas 24h", priority: "alta", signal: "PQL", dealValue: 480000, suggestedAction: "Ligar agora para fechar negociação", phone: "5511999990001" },
  { id: "al2", clientName: "Rafael Mendes", company: "Pago Já", reason: "Baixou whitepaper de compliance", priority: "alta", signal: "Engajamento", dealValue: 320000, suggestedAction: "Enviar case de cliente similar", phone: "5511999990002" },
  { id: "al3", clientName: "Caio Tavares", company: "InvestNow", reason: "Abandonou calculadora na metade", priority: "média", signal: "Dúvida", dealValue: 210000, suggestedAction: "Oferecer call de esclarecimento", phone: "5511999990003" },
  { id: "al4", clientName: "Beatriz Lima", company: "Banco Onda", reason: "Sem contato há 8 dias", priority: "média", signal: "Resfriamento", dealValue: 1200000, suggestedAction: "Mandar update do roadmap", phone: "5511999990004" },
  { id: "al5", clientName: "Sofia Andrade", company: "Cripto Hub", reason: "Sem contato há 30+ dias", priority: "baixa", signal: "Frio", dealValue: 95000, suggestedAction: "Reativar com novidade do produto", phone: "5511999990005" },
];

export const sellers: SellerRank[] = [
  { id: "s1", name: "Ana Ribeiro", initials: "AR", deals: 24, closed: 11, revenue: 3200000, conversion: 45.8 },
  { id: "s2", name: "Bruno Carvalho", initials: "BC", deals: 19, closed: 8, revenue: 2100000, conversion: 42.1 },
  { id: "s3", name: "Camila Souza", initials: "CS", deals: 22, closed: 8, revenue: 1850000, conversion: 36.4 },
  { id: "s4", name: "Diego Pereira", initials: "DP", deals: 17, closed: 5, revenue: 1100000, conversion: 29.4 },
  { id: "s5", name: "Elena Martins", initials: "EM", deals: 14, closed: 3, revenue: 720000, conversion: 21.4 },
];

export const funnelStages = [
  { stage: "Acesso ao Portal", count: 142, pct: 100 },
  { stage: "Explorou Protótipos", count: 98, pct: 69 },
  { stage: "Usou Calculadora", count: 64, pct: 45 },
  { stage: "Baixou Materiais", count: 41, pct: 29 },
  { stage: "Proposta Aceita", count: 18, pct: 13 },
];

export const playbooks = [
  { objection: "Preço está acima do orçamento", response: "Demonstre ROI em 90 dias com a calculadora BaaS e ofereça plano de migração gradual. Cliente similar economizou 35% no primeiro ano." },
  { objection: "Já temos um fornecedor atual", response: "Reconheça a parceria existente. Posicione Azify como camada complementar para pagamentos internacionais — sem ruptura, apenas expansão de capacidade." },
  { objection: "Precisamos avaliar compliance", response: "Compartilhe o pacote de compliance (BACEN, LGPD, ISO 27001) e ofereça call com nosso CISO. Material disponível em 1 clique no portal." },
  { objection: "Time técnico não tem bandwidth", response: "Apresente o backoffice white-label: integração em 2 sprints com nosso time de Solutions Engineering apoiando." },
];

export const materials = [
  { id: "m1", title: "Whitepaper Compliance BaaS", type: "PDF", size: "2.4 MB" },
  { id: "m2", title: "Case Study — Banco Digital X", type: "PDF", size: "1.8 MB" },
  { id: "m3", title: "Apresentação Institucional", type: "PDF", size: "5.1 MB" },
  { id: "m4", title: "Demo Pagamentos Internacionais", type: "MP4", size: "48 MB" },
  { id: "m5", title: "Tabela de Tarifas 2025", type: "PDF", size: "320 KB" },
];

export const whatsappInsights = {
  bestDay: "Terça-feira",
  bestHour: "10h – 11h",
  avgResponseTime: "12 min",
  sentiment: "Positivo" as "Positivo" | "Neutro" | "Negativo",
  sentimentScore: 0.78,
  messagesLast7d: 42,
  responseRate: 0.86,
  connectionStatus: "Conectado" as "Conectado" | "Desconectado",
  provider: "Z-API",
};

export const auditLog = [
  { id: "au1", action: "Link gerado", user: "Ana Ribeiro", target: "marina@fintechbr.com", time: "hoje 09:42" },
  { id: "au2", action: "Link acessado", user: "Cliente", target: "marina@fintechbr.com", time: "hoje 10:01" },
  { id: "au3", action: "Link revogado", user: "Bruno Carvalho", target: "ex-prospect@old.com", time: "ontem 18:15" },
  { id: "au4", action: "Link gerado", user: "Camila Souza", target: "rafael@pagoja.com", time: "ontem 14:22" },
  { id: "au5", action: "Link gerado", user: "Ana Ribeiro", target: "bia@bancoonda.com", time: "2 dias atrás" },
];
