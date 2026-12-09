// Convite de agenda (.ics) gerado por regras de código. Sem IA, sem calendário externo.
export const INVITE_TZ = "America/Sao_Paulo";

export type IcsEvent = {
  uid: string; sequence: number; start: Date; end: Date; stamp: Date;
  title: string; description?: string | null; location?: string | null; url?: string | null;
  cancelled?: boolean;
};

/** Escapa texto conforme RFC 5545 e remove quebras/controles que permitiriam injetar propriedades. */
export function icsEscape(v: string): string {
  return v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Dobra linhas em 75 octetos (UTF-8) com CRLF + espaço. */
export function icsFold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length ? 74 : 75;
    if (bytes + b > limit) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function safeUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try { const p = new URL(u.trim()); return p.protocol === "https:" || p.protocol === "http:" ? p.toString() : null; } catch { return null; }
}

export function buildIcs(e: IcsEvent): string {
  if (!(e.end.getTime() > e.start.getTime())) throw new Error("Duração precisa ser positiva");
  if (!/^[A-Za-z0-9@._-]{8,120}$/.test(e.uid)) throw new Error("UID inválido");
  const url = safeUrl(e.url);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//O3 Trade//O3 Trade OS//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `SEQUENCE:${Math.max(0, Math.floor(e.sequence))}`,
    `DTSTAMP:${icsDate(e.stamp)}`,
    `DTSTART:${icsDate(e.start)}`,
    `DTEND:${icsDate(e.end)}`,
    `SUMMARY:${icsEscape(e.title.slice(0, 200))}`,
  ];
  const desc = [e.description ?? "", url ? `Link: ${url}` : ""].filter(Boolean).join("\n");
  if (desc) lines.push(`DESCRIPTION:${icsEscape(desc.slice(0, 1500))}`);
  if (e.location) lines.push(`LOCATION:${icsEscape(e.location.slice(0, 300))}`);
  if (url) lines.push(`URL:${icsEscape(url)}`);
  lines.push(`STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT", "END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

/** Converte data/hora local de São Paulo ("2026-11-20", "14:30") para UTC. */
export function saoPauloToUtc(ymd: string, hm: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !/^\d{2}:\d{2}$/.test(hm)) throw new Error("Data ou horário inválido");
  const guess = new Date(`${ymd}T${hm}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: INVITE_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
  const d = new Date(guess.getTime() - (asLocal - guess.getTime()));
  if (Number.isNaN(d.getTime())) throw new Error("Data ou horário inválido");
  return d;
}

export function fmtSaoPaulo(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: INVITE_TZ, dateStyle: "full", timeStyle: "short" }).format(d);
}

export function googleCalendarUrl(e: Pick<IcsEvent, "title" | "start" | "end" | "description" | "location">): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${icsDate(e.start)}/${icsDate(e.end)}` });
  if (e.description) q.set("details", e.description);
  if (e.location) q.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
export function outlookCalendarUrl(e: Pick<IcsEvent, "title" | "start" | "end" | "description" | "location">): string {
  const q = new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: e.title, startdt: e.start.toISOString(), enddt: e.end.toISOString() });
  if (e.description) q.set("body", e.description);
  if (e.location) q.set("location", e.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q.toString()}`;
}

export type InviteKind = "convite" | "remarcacao" | "cancelamento";
export type InviteRecipient = "cliente" | "vendedor";
export type InviteChannel = "whatsapp" | "email";

/** Chave de idempotência: agendamento + versão + destinatário + canal + tipo. */
export function inviteActionKey(apptId: string, version: number, recipient: InviteRecipient, channel: InviteChannel, kind: InviteKind) {
  return `invite:${apptId}:v${version}:${recipient}:${channel}:${kind}`;
}

/** Decide o estado inicial de cada entrega. E-mail só sai para o destinatário de teste autorizado. */
export function planDelivery(channel: InviteChannel, address: string | null | undefined, opts: { allowedEmail: string; whatsappAvailable: boolean }): { status: "pendente" | "bloqueado" | "pendencia"; reason: string | null } {
  const a = (address ?? "").trim().toLowerCase();
  if (!a) return { status: "pendencia", reason: channel === "email" ? "Sem e-mail cadastrado" : "Sem WhatsApp conhecido" };
  if (channel === "email") return a === opts.allowedEmail ? { status: "pendente", reason: null } : { status: "bloqueado", reason: "E-mail em modo teste: só envia ao endereço de teste até verificar o domínio" };
  return opts.whatsappAvailable ? { status: "pendente", reason: null } : { status: "pendencia", reason: "Canal WhatsApp indisponível" };
}

export function newPublicToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
