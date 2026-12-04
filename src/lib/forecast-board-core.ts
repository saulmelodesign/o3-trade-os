/**
 * Painel "Reunião Forecast" (formato do dashboard do HubSpot): regras puras.
 * Tudo é calculado a partir da mesma população de negócios, contatos, histórico de etapas
 * e casos de onboarding, no fuso da empresa. Semanas começam na segunda-feira.
 */
import { quarterOf, quarterRange, todayInTz } from "./forecast-core";

export type BoardDeal = {
  id: string;
  title: string;
  created_at: string;
  status: string; // aberto | ganho | perdido
  closed_at: string | null;
  expected_close_at: string | null;
  owner_name: string | null;
  pipeline_id: string;
  pipeline_name: string;
  stage_name: string;
  stage_probability: number | null;
  stage_is_won: boolean;
  stage_is_lost: boolean;
  source: string | null;
  priority: string | null;
  action_plan: string | null;
  setup_amount: number | null;
  mrr_amount: number | null;
  company_name: string | null;
  loss_reason: string | null;
  contact_created_at: string | null;
  qualified: boolean | null; // propriedade "Oportunidade qualificada?"
  no_show: boolean | null;
};
export type BoardMove = {
  deal_id: string;
  stage_name: string;
  is_lost: boolean;
  changed_at: string;
};
export type BoardContact = { created_at: string; source: string | null };
export type BoardCase = {
  title: string;
  company_name: string | null;
  stage_label: string;
  created_at: string;
  owner: string | null;
  products: string | null;
};
export type BoardGoals = {
  setup: number | null;
  mrr: number | null;
  proposals: number | null;
  partnerSetup: number | null;
  partnerMrr: number | null;
};

export type Series = { key: string; label: string }[];
export type Row = Record<string, number | string>;

const fold = (v: string | null | undefined) =>
  (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
export const localDay = (iso: string, tz: string) => todayInTz(tz, new Date(iso));

/** Segunda-feira da semana do dia (AAAA-MM-DD). */
export function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** As últimas N semanas, da mais antiga para a atual. */
export function lastWeeks(today: string, n: number): string[] {
  const cur = weekOf(today);
  return Array.from({ length: n }, (_, i) => addDays(cur, -7 * (n - 1 - i)));
}
export const weekLabel = (w: string) => `${w.slice(8, 10)}/${w.slice(5, 7)}`;

/** Origem normalizada nos grupos do painel. */
export function sourceGroup(
  s: string | null | undefined,
): "inbound" | "outbound" | "eventos" | "parcerias" | "network" | "outro" {
  const v = fold(s);
  if (!v) return "outro";
  if (
    v.includes("inbound") ||
    v.includes("site") ||
    v.includes("formul") ||
    v.includes("lp-") ||
    v.includes("webinar")
  )
    return "inbound";
  if (v.includes("outbound")) return "outbound";
  if (v.includes("evento")) return "eventos";
  if (v.includes("parceri") || v.includes("indica")) return "parcerias";
  if (v.includes("network")) return "network";
  return "outro";
}
export const SOURCE_LABEL: Record<string, string> = {
  inbound: "Inbound",
  outbound: "Outbound",
  eventos: "Eventos",
  parcerias: "Parcerias",
  network: "Network",
  outro: "Outro",
};

/** Etapas pelo nome (os pipelines do HubSpot usam nomes, não chaves). */
export const isScheduledStage = (n: string) => /reuni[aã]o agendada/i.test(n);
export const isProposalStage = (n: string) => /proposta enviada/i.test(n);
export const isPartnerPipeline = (n: string) => /parceir/i.test(n);

/** Barras semanais empilhadas por uma dimensão (até `cap` grupos; o resto vira "Outros"). */
export function weeklyStack(items: { day: string; group: string }[], weeks: string[], cap = 5) {
  const inRange = items.filter((i) => weeks.includes(weekOf(i.day)));
  const totals = new Map<string, number>();
  for (const i of inRange) totals.set(i.group, (totals.get(i.group) ?? 0) + 1);
  const top = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([g]) => g);
  const keep = top.slice(0, cap);
  const hasOther = top.length > cap;
  const series: Series = [
    ...keep.map((g, i) => ({ key: `s${i}`, label: g })),
    ...(hasOther ? [{ key: "other", label: "Outros" }] : []),
  ];
  const rows: Row[] = weeks.map((w) => {
    const row: Row = { week: weekLabel(w), total: 0 };
    for (const s of series) row[s.key] = 0;
    for (const i of inRange) {
      if (weekOf(i.day) !== w) continue;
      const k = keep.includes(i.group) ? `s${keep.indexOf(i.group)}` : "other";
      row[k] = (row[k] as number) + 1;
      row.total = (row.total as number) + 1;
    }
    return row;
  });
  const avg = weeks.length ? inRange.length / weeks.length : 0;
  return { series, rows, total: inRange.length, avg: Math.round(avg * 10) / 10 };
}

/** Mês a mês do trimestre atual contra o mesmo mês do trimestre anterior. */
export function quarterCompare(days: string[], today: string) {
  const { year, quarter } = quarterOf(today);
  const prev = quarter === 1 ? { year: year - 1, quarter: 4 } : { year, quarter: quarter - 1 };
  const cur = quarterRange(year, quarter);
  const pr = quarterRange(prev.year, prev.quarter);
  const MONTH = [
    "jan",
    "fev",
    "mar",
    "abr",
    "mai",
    "jun",
    "jul",
    "ago",
    "set",
    "out",
    "nov",
    "dez",
  ];
  const rows = [0, 1, 2].map((i) => {
    const m = (quarter - 1) * 3 + i; // 0-based
    const pm = (prev.quarter - 1) * 3 + i;
    const key = (y: number, mm: number) => `${y}-${String(mm + 1).padStart(2, "0")}`;
    return {
      month: `${MONTH[m]} x ${MONTH[pm]}`,
      atual: days.filter((d) => d.startsWith(key(year, m))).length,
      anterior: days.filter((d) => d.startsWith(key(prev.year, pm))).length,
    };
  });
  return {
    rows,
    current: days.filter((d) => d >= cur.start && d < cur.end).length,
    previous: days.filter((d) => d >= pr.start && d < pr.end).length,
    label: cur.label,
    prevLabel: pr.label,
  };
}

const ratio = (num: number, den: number) => ({
  value: den > 0 ? Math.round((num / den) * 1000) / 10 : null,
  num,
  den,
});
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const sum = (xs: (number | null)[]) => xs.reduce<number>((t, x) => t + (x ?? 0), 0);

export type BoardInput = {
  tz: string;
  now?: Date;
  deals: BoardDeal[];
  moves: BoardMove[];
  contacts: BoardContact[];
  onboarding: BoardCase[];
  goals: BoardGoals;
  weeks?: number;
};

export function buildBoard(i: BoardInput) {
  const today = todayInTz(i.tz, i.now);
  const weeks = lastWeeks(today, i.weeks ?? 13);
  const firstWeek = weeks[0];
  const lastWeek = weeks[weeks.length - 2] ?? weeks[0]; // semana anterior (completa)
  const day = (iso: string) => localDay(iso, i.tz);
  const byId = new Map(i.deals.map((d) => [d.id, d]));
  const salesDeals = i.deals.filter((d) => !isPartnerPipeline(d.pipeline_name));
  const owner = (d: BoardDeal) => d.owner_name || "Sem responsável";

  // Primeira entrada de cada negócio em "Reunião agendada" e em "Proposta enviada".
  const firstEntry = (test: (n: string) => boolean) => {
    const m = new Map<string, string>();
    for (const mv of [...i.moves].sort((a, b) => a.changed_at.localeCompare(b.changed_at))) {
      if (test(mv.stage_name) && !m.has(mv.deal_id)) m.set(mv.deal_id, day(mv.changed_at));
    }
    return m;
  };
  const scheduled = firstEntry(isScheduledStage);
  const realized = firstEntry((n) => /reuni[aã]o realizada/i.test(n));
  const proposals = firstEntry(isProposalStage);
  const lostMoves = new Map<string, string>();
  for (const mv of i.moves) if (mv.is_lost) lostMoves.set(mv.deal_id, day(mv.changed_at));

  const bySource = (g: string) => (d: BoardDeal) => sourceGroup(d.source) === g;
  const sched = (filter: (d: BoardDeal) => boolean) =>
    [...scheduled.entries()].flatMap(([id, dd]) => {
      const d = byId.get(id);
      return d && filter(d) ? [{ day: dd, group: owner(d) }] : [];
    });
  const props = (filter: (d: BoardDeal) => boolean) =>
    [...proposals.entries()].flatMap(([id, dd]) => {
      const d = byId.get(id);
      return d && filter(d) ? [{ day: dd, group: owner(d) }] : [];
    });

  // ---------- Inbound ----------
  // HubSpot: origem do lead = Inbound ou vazia
  const inboundContacts = i.contacts
    .filter((c) => !c.source || sourceGroup(c.source) === "inbound")
    .map((c) => day(c.created_at));
  const inboundDeals = salesDeals.filter(bySource("inbound"));
  const inboundInWindow = inboundDeals.filter((d) => day(d.created_at) >= firstWeek);
  const qNow = quarterOf(today);
  const qRange = quarterRange(qNow.year, qNow.quarter);
  const inQ = inboundDeals.filter(
    (d) => day(d.created_at) >= qRange.start && day(d.created_at) < qRange.end,
  );
  const inbound = {
    contacts: weeklyStack(
      inboundContacts.map((d) => ({ day: d, group: "Contatos" })),
      weeks,
      1,
    ),
    contactsQuarter: quarterCompare(inboundContacts, today),
    // HubSpot "Negócios agendados x Semana": negócios inbound do pipeline de vendas pela data de criação
    scheduled: weeklyStack(
      inboundDeals.map((d) => ({ day: day(d.created_at), group: owner(d) })),
      weeks,
    ),
    created: quarterCompare(
      inboundDeals.map((d) => day(d.created_at)),
      today,
    ),
    proposals: weeklyStack(props(bySource("inbound")), weeks),
    proposalsQuarter: quarterCompare(
      props(bySource("inbound")).map((x) => x.day),
      today,
    ),
    qualification: [
      { label: "Qualificada", value: inboundInWindow.filter((d) => d.qualified === true).length },
      {
        label: "Não qualificada",
        value: inboundInWindow.filter((d) => d.qualified === false).length,
      },
      { label: "Sem resposta", value: inboundInWindow.filter((d) => d.qualified === null).length },
    ],
    proposalGoal: {
      value: quarterCompare(
        props(bySource("inbound")).map((x) => x.day),
        today,
      ).current,
      goal: i.goals.proposals ?? 110,
    },
    // HubSpot: negócios inbound criados no trimestre; SQL = entraram em Proposta / entraram em Reunião agendada
    sqlRate: ratio(
      inQ.filter((d) => proposals.has(d.id)).length,
      inQ.filter((d) => scheduled.has(d.id)).length,
    ),
    // HubSpot: 1 − (entraram em Reunião realizada / entraram em Reunião agendada)
    noShow: (() => {
      const den = inQ.filter((d) => scheduled.has(d.id)).length;
      const done = inQ.filter((d) => realized.has(d.id)).length;
      return { value: den ? Math.round((1 - done / den) * 1000) / 10 : null, num: den - done, den };
    })(),
    daysToDeal: weeks.map((w) => {
      const xs = inboundDeals
        .filter(
          (d) =>
            weekOf(day(d.created_at)) === w &&
            d.contact_created_at &&
            d.contact_created_at <= d.created_at,
        )
        .map(
          (d) =>
            (new Date(d.created_at).getTime() - new Date(d.contact_created_at!).getTime()) /
            86400000,
        );
      return {
        week: weekLabel(w),
        dias: xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null,
        n: xs.length,
      };
    }),
  };

  // ---------- Outbound / Eventos ----------
  const outEv = (d: BoardDeal) => ["outbound", "eventos"].includes(sourceGroup(d.source));
  const outboundDeals = salesDeals.filter(bySource("outbound"));
  const outboundWindow = outboundDeals.filter((d) => day(d.created_at) >= firstWeek);
  const outbound = {
    // agendamentos de outbound/eventos empilhados pela origem (e não pelo dono)
    scheduled: weeklyStack(
      [...scheduled.entries()].flatMap(([id, dd]) => {
        const d = byId.get(id);
        return d && outEv(d) ? [{ day: dd, group: SOURCE_LABEL[sourceGroup(d.source)] }] : [];
      }),
      weeks,
    ),
    scheduledQuarter: quarterCompare(
      sched(outEv).map((x) => x.day),
      today,
    ),
    newLastWeek: outboundDeals.filter((d) => weekOf(day(d.created_at)) === lastWeek).map(dealLine),
    qualified: {
      value: pct(outboundWindow.filter((d) => d.qualified === true).length, outboundWindow.length),
      num: outboundWindow.filter((d) => d.qualified === true).length,
      den: outboundWindow.length,
    },
  };

  // ---------- Parcerias ----------
  const partnerSales = salesDeals.filter(bySource("parcerias"));
  const partnerPipe = i.deals.filter((d) => isPartnerPipeline(d.pipeline_name));
  const partners = {
    newDeals: weeklyStack(
      partnerSales.map((d) => ({ day: day(d.created_at), group: "Parcerias" })),
      weeks,
      1,
    ),
    newLastWeek: partnerSales.filter((d) => weekOf(day(d.created_at)) === lastWeek).map(dealLine),
    newPartners: weeklyStack(
      partnerPipe.map((d) => ({
        day: day(d.created_at),
        group: SOURCE_LABEL[sourceGroup(d.source)],
      })),
      weeks,
    ),
    proposals: weeklyStack(props(bySource("parcerias")), weeks),
    proposalsQuarter: quarterCompare(
      props(bySource("parcerias")).map((x) => x.day),
      today,
    ),
  };

  // ---------- Forecast do trimestre ----------
  const q = quarterOf(today);
  const qr = quarterRange(q.year, q.quarter);
  const inQuarter = (d: BoardDeal) =>
    !!d.expected_close_at && d.expected_close_at >= qr.start && d.expected_close_at < qr.end;
  const FORECAST_STAGE = /negocia|proposta aceita|compliance|^contrato$/i;
  const openQ = salesDeals.filter(
    (d) =>
      d.status === "aberto" &&
      inQuarter(d) &&
      !d.stage_is_lost &&
      FORECAST_STAGE.test(d.stage_name.trim()),
  );
  const partnerQ = openQ.filter(bySource("parcerias"));
  const wonQ = salesDeals.filter(
    (d) => d.status === "ganho" && d.closed_at && d.closed_at >= qr.start && d.closed_at < qr.end,
  );
  const wonPartnerQ = wonQ.filter(bySource("parcerias"));
  const forecast = {
    label: qr.label,
    setup: sum(openQ.map((d) => d.setup_amount)),
    mrr: sum(openQ.map((d) => d.mrr_amount)),
    count: openQ.length,
    partner: {
      setup: sum(partnerQ.map((d) => d.setup_amount)),
      mrr: sum(partnerQ.map((d) => d.mrr_amount)),
      count: partnerQ.length,
    },
    list: [...openQ]
      .sort(
        (a, b) =>
          (a.expected_close_at ?? "").localeCompare(b.expected_close_at ?? "") ||
          a.title.localeCompare(b.title),
      )
      .map(dealLine),
    goals: {
      setup: { value: sum(wonQ.map((d) => d.setup_amount)), goal: i.goals.setup },
      mrr: { value: sum(wonQ.map((d) => d.mrr_amount)), goal: i.goals.mrr },
      partnerSetup: {
        value: sum(wonPartnerQ.map((d) => d.setup_amount)),
        goal: i.goals.partnerSetup,
      },
      partnerMrr: { value: sum(wonPartnerQ.map((d) => d.mrr_amount)), goal: i.goals.partnerMrr },
    },
  };

  // ---------- Estoque e perdas ----------
  const STOCK = /reuni[aã]o realizada|proposta|negocia|aceita|compliance|contrato/i;
  const stock = salesDeals.filter(
    (d) => d.status === "aberto" && STOCK.test(d.stage_name) && !/assinado/i.test(d.stage_name),
  );
  const stockByOwner = [
    ...stock
      .reduce((m, d) => m.set(owner(d), (m.get(owner(d)) ?? 0) + 1), new Map<string, number>())
      .entries(),
  ]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const MONTH = [
    "jan",
    "fev",
    "mar",
    "abr",
    "mai",
    "jun",
    "jul",
    "ago",
    "set",
    "out",
    "nov",
    "dez",
  ];
  const months = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (11 - k));
    return d.toISOString().slice(0, 7);
  });
  const proposalItems = [...proposals.entries()].flatMap(([id, dd]) => {
    const d = byId.get(id);
    return d && !isPartnerPipeline(d.pipeline_name)
      ? [{ month: dd.slice(0, 7), group: SOURCE_LABEL[sourceGroup(d.source)] }]
      : [];
  });
  const sourceOrder = ["Inbound", "Outbound", "Parcerias", "Eventos", "Network", "Outro"].filter(
    (g) => proposalItems.some((x) => x.group === g),
  );
  const proposalsByMonth = {
    series: sourceOrder.map((g, k) => ({ key: `s${k}`, label: g })),
    rows: months.map((m) => {
      const row: Row = { month: `${MONTH[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}` };
      sourceOrder.forEach((g, k) => {
        row[`s${k}`] = proposalItems.filter((x) => x.month === m && x.group === g).length;
      });
      return row;
    }),
  };
  const lostItems = [...lostMoves.entries()].flatMap(([id, dd]) => {
    const d = byId.get(id);
    return d && !isPartnerPipeline(d.pipeline_name)
      ? [{ day: dd, group: SOURCE_LABEL[sourceGroup(d.source)] }]
      : [];
  });
  const lost = {
    weekly: weeklyStack(lostItems, weeks),
    lastWeek: [...lostMoves.entries()]
      .filter(([id, dd]) => weekOf(dd) === lastWeek && proposals.has(id))
      .flatMap(([id, dd]) => {
        const d = byId.get(id);
        return d ? [{ ...dealLine(d), lostAt: dd }] : [];
      }),
  };

  return {
    today,
    weekRange: {
      from: weekLabel(firstWeek),
      to: weekLabel(weeks[weeks.length - 1]),
      lastWeek: weekLabel(lastWeek),
    },
    inbound,
    outbound,
    partners,
    forecast,
    stock: { total: stock.length, byOwner: stockByOwner },
    proposalsByMonth,
    lost,
    onboarding: i.onboarding,
  };
}

function dealLine(d: BoardDeal) {
  return {
    id: d.id,
    title: d.title,
    company: d.company_name,
    closeAt: d.expected_close_at,
    owner: d.owner_name,
    stage: d.stage_name,
    pipeline: d.pipeline_name,
    setup: d.setup_amount,
    mrr: d.mrr_amount,
    source: d.source,
    plan: d.action_plan,
    priority: d.priority,
    createdAt: d.created_at,
  };
}
export type ForecastBoard = ReturnType<typeof buildBoard>;
