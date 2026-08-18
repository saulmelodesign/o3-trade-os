// Agregações de engajamento (mensagens + cliques em botões).
// Server-only: usado pelas server fns em group-insights.functions.ts.

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const SEED_TYPES = new Set(["group-seed", "seed"]);

export type ButtonCampaign = {
  source_message_id: string | null;
  label: string;
  total: number;
  options: { button_text: string; count: number }[];
  last_click_at: string | null;
};

export type ButtonClick = {
  id: string;
  phone: string | null;
  name: string;
  button_text: string;
  button_id: string | null;
  clicked_at: string;
  group_id: string | null;
  group_name: string | null;
};

export type HourDayCell = { day: number; hour: number; count: number };

export type GroupInsights = {
  days: number;
  messages: number;
  activeMembers: number;
  members: number;
  buttonClicks: number;
  uniqueClickers: number;
  responseRate: number; // % de membros que clicaram em algum botão
  perDay: { date: string; count: number }[];
  byWeekday: { label: string; count: number }[];
  byHour: { hour: number; count: number }[];
  heat: HourDayCell[];
  campaigns: ButtonCampaign[];
  clicks: ButtonClick[];
  topMembers: { name: string; count: number }[];
};

export type CommunityInsights = {
  days: number;
  messages: number;
  activeMembers: number;
  buttonClicks: number;
  bestHour: string;
  bestWeekday: string;
  byWeekday: { label: string; count: number }[];
  byHour: { hour: number; count: number }[];
  heat: HourDayCell[];
  perDay: { date: string; count: number }[];
  topGroups: { group_id: string; name: string; messages: number; clicks: number }[];
};

function sinceIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

type MsgRow = {
  sender_phone: string | null;
  sender_name: string | null;
  sent_at: string;
  message_type: string | null;
  group_id: string | null;
  from_me: boolean | null;
};

function buildTimeSeries(rows: MsgRow[]) {
  const heatMap = new Map<string, number>();
  const perDayMap = new Map<string, number>();
  const weekday = new Array(7).fill(0) as number[];
  const hours = new Array(24).fill(0) as number[];

  for (const r of rows) {
    const d = new Date(r.sent_at);
    const day = d.getDay();
    const hour = d.getHours();
    weekday[day] = (weekday[day] ?? 0) + 1;
    hours[hour] = (hours[hour] ?? 0) + 1;
    const key = `${day}:${hour}`;
    heatMap.set(key, (heatMap.get(key) ?? 0) + 1);
    const dayKey = d.toISOString().slice(0, 10);
    perDayMap.set(dayKey, (perDayMap.get(dayKey) ?? 0) + 1);
  }

  const heat: HourDayCell[] = [];
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      heat.push({ day, hour, count: heatMap.get(`${day}:${hour}`) ?? 0 });
    }
  }

  return {
    heat,
    perDay: [...perDayMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, count]) => ({ date, count })),
    byWeekday: weekday.map((count, i) => ({ label: WEEKDAYS[i]!, count })),
    byHour: hours.map((count, hour) => ({ hour, count })),
  };
}

async function nameMap(sb: Awaited<ReturnType<typeof admin>>, phones: string[]) {
  const map = new Map<string, string>();
  if (phones.length === 0) return map;
  const { data } = await sb
    .from("whatsapp_contact_identity")
    .select("phone, name")
    .in("phone", phones);
  for (const r of (data ?? []) as { phone: string; name: string | null }[]) {
    if (r.name) map.set(r.phone, r.name);
  }
  return map;
}

function fallbackName(phone: string | null) {
  if (!phone) return "Participante";
  return `Participante • ${phone.slice(-4)}`;
}

export async function getGroupInsightsImpl(groupId: string, days: number): Promise<GroupInsights> {
  const sb = await admin();
  const since = sinceIso(days);

  const [{ data: msgs }, { data: clicks }, { count: memberCount }] = await Promise.all([
    sb
      .from("whatsapp_messages")
      .select("sender_phone, sender_name, sent_at, message_type, group_id, from_me")
      .eq("group_id", groupId)
      .gte("sent_at", since)
      .order("sent_at", { ascending: false })
      .limit(5000),
    sb
      .from("whatsapp_button_events")
      .select("id, phone, button_id, button_text, source_message_id, clicked_at, group_id")
      .eq("group_id", groupId)
      .gte("clicked_at", since)
      .order("clicked_at", { ascending: false })
      .limit(2000),
    sb
      .from("whatsapp_group_participants")
      .select("phone", { count: "exact", head: true })
      .eq("group_id", groupId),
  ]);

  const rows = ((msgs ?? []) as MsgRow[]).filter((m) => !SEED_TYPES.has(m.message_type ?? ""));
  const inbound = rows.filter((m) => !m.from_me);
  const series = buildTimeSeries(rows);

  const clickRows = (clicks ?? []) as {
    id: string; phone: string | null; button_id: string | null; button_text: string | null;
    source_message_id: string | null; clicked_at: string; group_id: string | null;
  }[];

  const phones = [...new Set(clickRows.map((c) => c.phone).filter((p): p is string => Boolean(p)))];
  const names = await nameMap(sb, phones);

  const campaignMap = new Map<string, ButtonCampaign>();
  for (const c of clickRows) {
    const key = c.source_message_id ?? "sem-referencia";
    const existing = campaignMap.get(key) ?? {
      source_message_id: c.source_message_id,
      label: c.source_message_id ? `Campanha ${key.slice(-6)}` : "Botões (sem referência)",
      total: 0,
      options: [],
      last_click_at: c.clicked_at,
    };
    existing.total += 1;
    const label = c.button_text ?? c.button_id ?? "—";
    const opt = existing.options.find((o) => o.button_text === label);
    if (opt) opt.count += 1;
    else existing.options.push({ button_text: label, count: 1 });
    if (!existing.last_click_at || c.clicked_at > existing.last_click_at) existing.last_click_at = c.clicked_at;
    campaignMap.set(key, existing);
  }

  const senderCount = new Map<string, number>();
  for (const m of inbound) {
    const key = m.sender_name || m.sender_phone || "—";
    senderCount.set(key, (senderCount.get(key) ?? 0) + 1);
  }

  const members = memberCount ?? 0;
  const uniqueClickers = phones.length;

  return {
    days,
    messages: rows.length,
    activeMembers: new Set(inbound.map((m) => m.sender_phone).filter(Boolean)).size,
    members,
    buttonClicks: clickRows.length,
    uniqueClickers,
    responseRate: members > 0 ? Math.round((uniqueClickers / members) * 1000) / 10 : 0,
    ...series,
    campaigns: [...campaignMap.values()].sort((a, b) => b.total - a.total),
    clicks: clickRows.slice(0, 100).map((c) => ({
      id: c.id,
      phone: c.phone,
      name: (c.phone && names.get(c.phone)) || fallbackName(c.phone),
      button_text: c.button_text ?? c.button_id ?? "—",
      button_id: c.button_id,
      clicked_at: c.clicked_at,
      group_id: c.group_id,
      group_name: null,
    })),
    topMembers: [...senderCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count })),
  };
}

export async function getCommunityInsightsImpl(days: number): Promise<CommunityInsights> {
  const sb = await admin();
  const since = sinceIso(days);

  const [{ data: msgs }, { data: clicks }, { data: groups }] = await Promise.all([
    sb
      .from("whatsapp_messages")
      .select("sender_phone, sender_name, sent_at, message_type, group_id, from_me")
      .eq("is_group", true)
      .gte("sent_at", since)
      .order("sent_at", { ascending: false })
      .limit(10000),
    sb.from("whatsapp_button_events").select("group_id, clicked_at").gte("clicked_at", since).limit(5000),
    sb.from("whatsapp_groups").select("group_id, name"),
  ]);

  const rows = ((msgs ?? []) as MsgRow[]).filter((m) => !SEED_TYPES.has(m.message_type ?? ""));
  const inbound = rows.filter((m) => !m.from_me);
  const series = buildTimeSeries(rows);

  const groupNames = new Map(((groups ?? []) as { group_id: string; name: string }[]).map((g) => [g.group_id, g.name]));
  const clickRows = (clicks ?? []) as { group_id: string | null; clicked_at: string }[];

  const perGroup = new Map<string, { messages: number; clicks: number }>();
  for (const m of rows) {
    if (!m.group_id) continue;
    const cur = perGroup.get(m.group_id) ?? { messages: 0, clicks: 0 };
    cur.messages += 1;
    perGroup.set(m.group_id, cur);
  }
  for (const c of clickRows) {
    if (!c.group_id) continue;
    const cur = perGroup.get(c.group_id) ?? { messages: 0, clicks: 0 };
    cur.clicks += 1;
    perGroup.set(c.group_id, cur);
  }

  const bestHourEntry = [...series.byHour].sort((a, b) => b.count - a.count)[0];
  const bestWeekdayEntry = [...series.byWeekday].sort((a, b) => b.count - a.count)[0];

  return {
    days,
    messages: rows.length,
    activeMembers: new Set(inbound.map((m) => m.sender_phone).filter(Boolean)).size,
    buttonClicks: clickRows.length,
    bestHour: bestHourEntry && bestHourEntry.count > 0 ? `${String(bestHourEntry.hour).padStart(2, "0")}h` : "—",
    bestWeekday: bestWeekdayEntry && bestWeekdayEntry.count > 0 ? bestWeekdayEntry.label : "—",
    ...series,
    topGroups: [...perGroup.entries()]
      .map(([group_id, v]) => ({ group_id, name: groupNames.get(group_id) ?? group_id, ...v }))
      .sort((a, b) => b.messages + b.clicks * 3 - (a.messages + a.clicks * 3))
      .slice(0, 6),
  };
}
