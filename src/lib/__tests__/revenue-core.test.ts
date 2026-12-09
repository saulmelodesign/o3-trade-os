import { describe, expect, it } from "vitest";
import { isOptOut, asksForHuman, scoreLead, mapZapiStatus, nextStatus, suppressionReason, generateSlots, planWaves, renderTemplate, csvSafe, sanitizeBlocks, budgetLevel, zonedToUtc, abmAlerts, EVAL_CASES } from "../revenue-core";

describe("descadastro e pedido de humano", () => {
  it("SAIR é descadastro", () => expect(isOptOut("SAIR")).toBe(true));
  it("'parar de copiar para planilha' não é descadastro", () => expect(isOptOut("Quero parar de copiar dados para planilha")).toBe(false));
  it("pedido explícito de atendente", () => expect(asksForHuman("Quero falar com um atendente")).toBe(true));
  it("'minha equipe' não é pedido de humano", () => expect(asksForHuman("Minha equipe perde horas conciliando")).toBe(false));
});

describe("score de qualificação", () => {
  const ev = { message_id: "m1" };
  it("pontuação máxima 40/30/20/10", () => {
    const r = scoreLead([{ field: "perfil", value: "fintech", strength: "confirmado", ...ev }, { field: "problema", value: "x", strength: "confirmado", ...ev }, { field: "prazo", value: "q1", strength: "confirmado", ...ev }, { field: "decisao", value: "sim", strength: "confirmado", ...ev }], { interest: true });
    expect([r.perfil, r.problema, r.prazo, r.decisao, r.total]).toEqual([40, 30, 20, 10, 100]);
  });
  it("sem evidência vale zero", () => expect(scoreLead([{ field: "perfil", value: "x", strength: "confirmado" }], { interest: true }).perfil).toBe(0));
  it("reunião exige >=60, perfil e problema confirmados e interesse", () => {
    const facts = [{ field: "perfil" as const, value: "a", strength: "confirmado" as const, ...ev }, { field: "problema" as const, value: "b", strength: "confirmado" as const, ...ev }];
    expect(scoreLead(facts, { interest: true }).meetingEligible).toBe(true);
    expect(scoreLead(facts, { interest: false }).meetingEligible).toBe(false);
  });
});

describe("status do WhatsApp", () => {
  it("READ_BY_ME não conta como leitura do destinatário", () => expect(mapZapiStatus("READ_BY_ME").recipientEvent).toBe(false));
  it("evento atrasado não regride", () => expect(nextStatus({ status: "lido", rank: 3 }, mapZapiStatus("SENT")).status).toBe("lido"));
});

describe("envio proativo", () => {
  const base = { optedOut: false, humanActive: false, repliedSince: false, hasMeeting: false, recentProactive: 0, cap: 2, connected: true };
  it("descadastro suprime", () => expect(suppressionReason({ ...base, optedOut: true })).toBe("descadastrado"));
  it("limite de 2 tentativas", () => expect(suppressionReason({ ...base, recentProactive: 2 })).toBe("limite de contatos atingido"));
  it("livre quando elegível", () => expect(suppressionReason(base)).toBeNull());
});

describe("agenda", () => {
  const rules = { duration: 30, buffer: 15, minNoticeH: 0, startHour: 9, endHour: 11, weekdays: [1, 2, 3, 4, 5], timezone: "America/Sao_Paulo" };
  it("9h em São Paulo = 12h UTC", () => expect(zonedToUtc("2030-01-07", 540, "America/Sao_Paulo").toISOString()).toBe("2030-01-07T12:00:00.000Z"));
  it("horário ocupado some da lista", () => {
    const all = generateSlots("2030-01-07", rules, [], new Date("2029-01-01"));
    const busy = generateSlots("2030-01-07", rules, [{ start: all[0], end: new Date(all[0].getTime() + 1800000) }], new Date("2029-01-01"));
    expect(all.length).toBe(3);
    expect(busy.length).toBe(2);
  });
  it("fim de semana sem vagas", () => expect(generateSlots("2030-01-05", rules, [], new Date("2029-01-01"))).toEqual([]));
});

describe("ABM, campanhas, páginas e orçamento", () => {
  it("onda inicial 12 e restante = total - 12", () => expect(planWaves(25, 300)).toMatchObject({ wave1: 12, wave2: 13, costWave1: 3600 }));
  it("variável ausente é detectada", () => expect(renderTemplate("Olá {{nome}} da {{empresa}}", { nome: "Ana" }).missing).toEqual(["empresa"]));
  it("CSV neutraliza fórmula", () => expect(csvSafe("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`));
  it("bloco com javascript: é descartado", () => expect(sanitizeBlocks([{ type: "links", items: [{ label: "x", url: "javascript:alert(1)" }] }])).toEqual([{ type: "links", items: [] }]));
  it("formulário aceita apenas campos de seleção com identificador válido", () => {
    const id = "cf_12345678-1234-1234-1234-123456789abc";
    expect(sanitizeBlocks([{ type: "form", fields: ["nome", id, "cf_invalid", "<script>"] }])).toMatchObject([{ type: "form", fields: ["nome", id] }]);
  });
  it("alertas 70/90/100", () => expect([budgetLevel(69, 100), budgetLevel(70, 100), budgetLevel(95, 100), budgetLevel(100, 100)]).toEqual([0, 70, 90, 100]));
  it("single-thread alerta", () => expect(abmAlerts({ touchesDone: 0, decisors: 1, influencers: 0 })).toContain("Single-thread: só um contato mapeado"));
  it("pelo menos 30 cenários de avaliação", () => expect(EVAL_CASES.length).toBeGreaterThanOrEqual(30));
});

import { mapSiteFormFields } from "../revenue-core";
describe("formulários do site", () => {
  it("mapeia nomes em português", () => expect(mapSiteFormFields({ nome: "Ana", telefone: "(11) 99999-0000", empresa: "ACME", email: "ana@acme.com" })).toEqual({ name: "Ana", email: "ana@acme.com", phone: "(11) 99999-0000", company: "ACME", role: null }));
  it("mapeia campos estilo RD/WordPress", () => { const r = mapSiteFormFields({ "your-name": "Bia", personal_phone: "11988887777", "form[email]": "b@x.io" }); expect(r.name).toBe("Bia"); expect(r.phone).toBe("11988887777"); expect(r.email).toBe("b@x.io"); });
  it("acha e-mail por conteúdo", () => expect(mapSiteFormFields({ campo1: "c@d.com" }).email).toBe("c@d.com"));
  it("rejeita e-mail inválido", () => expect(mapSiteFormFields({ email: "xx" }).email).toBeNull());
});

import { siteFormSource, phoneVariants, visibleFormFields, conversionNotice } from "../revenue-core";
describe("conversões do site — origem, campos e aviso", () => {
  it("origem reconhece a URL do formulário", () => {
    expect(siteFormSource("https://www.o3trade.com/teste-conversao/?x=1", "O3 Trade | Título")).toBe("site:o3trade.com/teste-conversao");
    expect(siteFormSource("https://lp.o3trade.com/sales", null, "google")).toBe("site:lp.o3trade.com/sales:google");
    expect(siteFormSource(null, "Contato")).toBe("site:Contato");
  });
  it("mantém campos extras como Location e esconde sensíveis", () => {
    expect(visibleFormFields({ Name: "saul", Location: "amsterdam", senha: "x", "0-1/cpf": "1" })).toEqual([["Name", "saul"], ["Location", "amsterdam"]]);
  });
  it("variantes de celular com e sem o 9", () => {
    expect(phoneVariants("5511999227272")).toEqual(["5511999227272", "551199227272"]);
    expect(phoneVariants("551199227272")).toEqual(["551199227272", "5511999227272"]);
  });
  it("aviso inclui nome e campos do formulário", () => {
    const t = conversionNotice({ name: "saul", source: "site:o3trade.com/x", fields: { Location: "amsterdam" } });
    expect(t).toContain("*saul*");
    expect(t).toContain("Location: amsterdam");
  });
});

import { normalizeNotifyPhones, notifyPhonesFromSettings } from "../revenue-core";
describe("números do aviso de conversão", () => {
  it("adiciona 55, remove repetidos e inválidos", () => {
    expect(normalizeNotifyPhones(["11 99999-8888", "5511999998888", "123", "(21) 98888-7777"])).toEqual(["5511999998888", "5521988887777"]);
  });
  it("limita a 5 números", () => {
    expect(normalizeNotifyPhones(["11911111111","11922222222","11933333333","11944444444","11955555555","11966666666"])).toHaveLength(5);
  });
  it("mantém o número antigo como primeiro da lista", () => {
    expect(notifyPhonesFromSettings({ conversion_notify_phone: "5511999998888" })).toEqual(["5511999998888"]);
  });
});

import { deviceMessageMeansHuman } from "../revenue-core";
describe("piloto automático", () => {
  it("cópia da resposta da assistente não passa para humano", () => {
    expect(deviceMessageMeansHuman({ humanOnDevice: true, knownAppMessage: true, sameTextRecentlySentByApp: false })).toBe(false);
    expect(deviceMessageMeansHuman({ humanOnDevice: true, knownAppMessage: false, sameTextRecentlySentByApp: true })).toBe(false);
  });
  it("operador escrevendo pelo celular passa para humano", () => {
    expect(deviceMessageMeansHuman({ humanOnDevice: true, knownAppMessage: false, sameTextRecentlySentByApp: false })).toBe(true);
  });
});

import { stuckOutboxAction, needsAiReply } from "../revenue-core";
describe("envio preso e retomada da assistente", () => {
  it("cópia já recebida marca como enviado, sem reenviar", () => expect(stuckOutboxAction({ attempts: 1, echoed: true })).toBe("enviado"));
  it("primeiro corte fica incerto para não duplicar envio", () => expect(stuckOutboxAction({ attempts: 1, echoed: false })).toBe("incerto"));
  it("cortes repetidos não provocam reenvio", () => expect(stuckOutboxAction({ attempts: 2, echoed: false })).toBe("incerto"));
  it("cliente sem resposta há 40s precisa de resposta", () => expect(needsAiReply({ handling: "ia", awaitingReply: true, lastMessageAt: 0 }, 40000)).toBe(true));
  it("com humano não responde", () => expect(needsAiReply({ handling: "humano", awaitingReply: true, lastMessageAt: 0 }, 40000)).toBe(false));
  it("mensagem de 2h: varredura não pega, abrir a conversa pega", () => { expect(needsAiReply({ handling: "ia", awaitingReply: true, lastMessageAt: 0 }, 7200000)).toBe(false); expect(needsAiReply({ handling: "ia", awaitingReply: true, lastMessageAt: 0 }, 7200000, 86400000)).toBe(true); });
  it("antes de 30s ainda não", () => expect(needsAiReply({ handling: "ia", awaitingReply: true, lastMessageAt: 0 }, 10000)).toBe(false));
});

import { formSuccessMessage, pickUtms, sanitizeBlocks as sb2 } from "../revenue-core";
describe("landing pages", () => {
  it("material sem link não promete entrega imediata", () => {
    expect(formSuccessMessage({ kind: "material", registration: null, materialUrl: null })).toMatch(/equipe fará a entrega/);
    expect(formSuccessMessage({ kind: "material", registration: null, materialUrl: "https://x/a.pdf" })).toMatch(/disponível/);
  });
  it("webinar respeita o status da inscrição e nunca fala em e-mail enviado", () => {
    expect(formSuccessMessage({ kind: "webinar", registration: "espera", materialUrl: null })).toMatch(/lista de espera/);
    for (const k of ["landing", "material", "evento", "webinar"]) expect(formSuccessMessage({ kind: k, registration: "confirmada", materialUrl: null })).not.toMatch(/e-mail/i);
  });
  it("só UTMs conhecidas e curtas", () => expect(pickUtms({ utm_source: "ig", x: "y", utm_campaign: "a".repeat(200) })).toEqual({ utm_source: "ig", utm_campaign: "a".repeat(100) }));
  it("material e imagem só com https", () => {
    expect(sb2([{ type: "material", title: "E", url: "javascript:alert(1)" }])[0]).toMatchObject({ url: "" });
    expect(sb2([{ type: "image", url: "http://x/a.png", alt: "" }])).toEqual([]);
  });
});

describe("aviso de conversão para grupo", () => {
  it("aceita ID de grupo junto com número", () => {
    expect(normalizeNotifyPhones(["5511999227272", "120363419034872636-group"])).toEqual(["5511999227272", "120363419034872636-group"]);
  });
  it("converte @g.us para -group", () => {
    expect(normalizeNotifyPhones(["120363419034872636@g.us"])).toEqual(["120363419034872636-group"]);
  });
});

import { metaAttribution } from "../revenue-core";
describe("origem Meta no CRM", () => {
  it("lê campanha, conjunto e anúncio pelas UTMs da Meta", () => {
    expect(metaAttribution({ utm_source: "ig", utm_medium: "Instagram_Stories", utm_campaign: "Black Friday", utm_term: "Lookalike 1%", utm_content: "Video 02", utm_id: "1202" })).toEqual({ platform: "Instagram", paid: true, campaign: "Black Friday", adset: "Lookalike 1%", ad: "Video 02", placement: "Instagram_Stories", campaignId: "1202", clickId: false });
  });
  it("fbclid sem UTM ainda é Meta pago; referrer orgânico do Instagram é orgânico", () => {
    expect(metaAttribution({ fbclid: "abc" })).toMatchObject({ platform: "Meta", paid: true, clickId: true });
    expect(metaAttribution({}, "https://l.instagram.com/")).toMatchObject({ platform: "Instagram", paid: false });
    expect(metaAttribution({ utm_source: "facebook", utm_medium: "organic" })).toMatchObject({ platform: "Facebook", paid: false, placement: null });
  });
  it("Google ou direto não é Meta", () => {
    expect(metaAttribution({ utm_source: "google", gclid: "x" })).toBeNull();
    expect(metaAttribution(null, null)).toBeNull();
  });
});

import { cleanClosers, closerRules, handoffFromNote, handoffNote, withGabiHeart, DEFAULT_BOOKING } from "../revenue-core";
describe("agenda dos closers", () => {
  const id = "a1b2c3d4-0000-4000-8000-000000000001";
  it("limpa configuração e herda regras gerais", () => {
    const cs = cleanClosers([{ membershipId: id, weekdays: [5, 1, 1, 9], startHour: 10, endHour: 16 }, { membershipId: id }, { membershipId: "x" }, { membershipId: "a1b2c3d4-0000-4000-8000-000000000002", enabled: false, startHour: 18, endHour: 9 }]);
    expect(cs).toEqual([{ membershipId: id, enabled: true, weekdays: [1, 5], startHour: 10, endHour: 16 }, { membershipId: "a1b2c3d4-0000-4000-8000-000000000002", enabled: false }]);
    const base = { ...DEFAULT_BOOKING, timezone: "America/Sao_Paulo" };
    expect(closerRules(base, cs[0])).toMatchObject({ weekdays: [1, 5], startHour: 10, endHour: 16, duration: base.duration });
    expect(closerRules(base, cs[1])).toMatchObject({ weekdays: base.weekdays, startHour: base.startHour });
  });
  it("resumo da passagem vira nota e volta", () => {
    expect(handoffNote("  ")).toBeNull();
    const n = handoffNote("Quer começar este mês; ofereci reunião com a Juliana.")!;
    expect(handoffFromNote(n)).toBe("Quer começar este mês; ofereci reunião com a Juliana.");
    expect(handoffFromNote("outra nota")).toBeNull();
  });
});

describe("assinatura da Gabi", () => {
  it("troca a cor anterior e não duplica a assinatura", () => {
    expect(withGabiHeart("Olá! 💙")).toBe("Olá! 💜");
    expect(withGabiHeart(withGabiHeart("Olá!"))).toBe("Olá! 💜");
  });
});
