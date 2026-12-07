// Leitor mínimo de planilhas no navegador, sem dependências: .xlsx (zip + XML, descompactado com
// DecompressionStream) e .csv (vírgula ou ponto e vírgula, com aspas). Devolve a primeira aba
// como cabeçalho + linhas de texto. Datas do Excel viram "AAAA-MM-DD hh:mm:ss".

export type Sheet = { name: string; headers: string[]; rows: string[][] };

export async function readSheetFile(file: File): Promise<Sheet> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(await file.text(), file.name);
  if (!lower.endsWith(".xlsx")) throw new Error("Envie um arquivo .xlsx ou .csv");
  return readXlsx(new Uint8Array(await file.arrayBuffer()));
}

// ---------- CSV ----------
export function parseCsv(text: string, name = "planilha"): Sheet {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const [headers = [], ...rows] = out.filter((r) => r.some((c) => c.trim()));
  return { name, headers: headers.map((h) => h.trim()), rows };
}

// ---------- XLSX ----------
type Entry = { name: string; method: number; compSize: number; offset: number };

function zipEntries(buf: Uint8Array): Entry[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Arquivo .xlsx inválido");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const entries: Entry[] = [];
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Arquivo .xlsx inválido");
    const method = dv.getUint16(p + 10, true), compSize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    const lNameLen = dv.getUint16(local + 26, true), lExtraLen = dv.getUint16(local + 28, true);
    entries.push({ name, method, compSize, offset: local + 30 + lNameLen + lExtraLen });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflate(buf: Uint8Array, e: Entry): Promise<string> {
  const data = buf.slice(e.offset, e.offset + e.compSize);
  if (e.method === 0) return new TextDecoder().decode(data);
  if (e.method !== 8) throw new Error("Compressão do .xlsx não suportada");
  const ds = new DecompressionStream("deflate-raw");
  const out = await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer();
  return new TextDecoder().decode(out);
}

function colIndex(ref: string) {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function excelDate(serial: number) {
  const ms = Math.round((serial - 25569) * 86400000);
  const d = new Date(ms);
  const iso = d.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
}

type Ctx = { get: (name: string) => Promise<string | null>; xml: (s: string) => Document; shared: string[]; dateStyles: Set<number>; wb: Document; rels: Document };

async function openWorkbook(buf: Uint8Array): Promise<Ctx> {
  const entries = zipEntries(buf);
  const get = async (name: string) => { const e = entries.find((x) => x.name === name); return e ? inflate(buf, e) : null; };
  const parser = new DOMParser();
  const xml = (s: string) => parser.parseFromString(s, "application/xml");
  const wb = xml((await get("xl/workbook.xml")) ?? "");
  const rels = xml((await get("xl/_rels/workbook.xml.rels")) ?? "<Relationships/>");
  const sstXml = await get("xl/sharedStrings.xml");
  const shared = sstXml ? [...xml(sstXml).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join("")) : [];
  // Estilos de data: numFmt de data → célula numérica vira data.
  const stylesXml = await get("xl/styles.xml");
  const dateStyles = new Set<number>();
  if (stylesXml) {
    const st = xml(stylesXml);
    const custom = new Map([...st.getElementsByTagName("numFmt")].map((n) => [Number(n.getAttribute("numFmtId")), n.getAttribute("formatCode") ?? ""]));
    const xfs = st.getElementsByTagName("cellXfs")[0]?.getElementsByTagName("xf") ?? [];
    [...xfs].forEach((xf, i) => {
      const id = Number(xf.getAttribute("numFmtId") ?? 0);
      const code = custom.get(id) ?? "";
      if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (/[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, "")) && !/^[#0.,%\s]+$/.test(code))) dateStyles.add(i);
    });
  }
  return { get, xml, shared, dateStyles, wb, rels };
}

async function sheetGrid(ctx: Ctx, sheetEl: Element): Promise<string[][]> {
  const rid = sheetEl.getAttribute("r:id") ?? sheetEl.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const target = [...ctx.rels.getElementsByTagName("Relationship")].find((r) => r.getAttribute("Id") === rid)?.getAttribute("Target") ?? "worksheets/sheet1.xml";
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  const sheetXml = await ctx.get(path);
  if (!sheetXml) return [];
  const doc = ctx.xml(sheetXml);
  const grid: string[][] = [];
  for (const r of doc.getElementsByTagName("row")) {
    const line: string[] = [];
    for (const c of r.getElementsByTagName("c")) {
      const idx = colIndex(c.getAttribute("r") ?? "A");
      const t = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      let val = "";
      if (t === "s") val = ctx.shared[Number(v)] ?? "";
      else if (t === "inlineStr") val = [...c.getElementsByTagName("t")].map((x) => x.textContent ?? "").join("");
      else if (t === "b") val = v === "1" ? "true" : "false";
      else if (v && ctx.dateStyles.has(Number(c.getAttribute("s") ?? -1)) && !Number.isNaN(Number(v))) val = excelDate(Number(v));
      else val = v;
      line[idx] = val;
    }
    // a posição da linha importa (cabeçalhos em linhas fixas): linhas vazias são mantidas
    const rn = Number(r.getAttribute("r") ?? grid.length + 1);
    while (grid.length < rn - 1) grid.push([]);
    grid.push(Array.from(line, (x) => x ?? ""));
  }
  return grid;
}

export async function readXlsx(buf: Uint8Array): Promise<Sheet> {
  const ctx = await openWorkbook(buf);
  const first = ctx.wb.getElementsByTagName("sheet")[0];
  if (!first) throw new Error("A planilha não tem abas");
  const grid = await sheetGrid(ctx, first);
  if (!grid.length) throw new Error("Não achei a primeira aba da planilha");
  const [headers = [], ...rows] = grid.filter((r) => r.some((c) => c.trim()));
  return { name: first.getAttribute("name") ?? "Planilha", headers: headers.map((h) => h.trim()), rows };
}

/** Todas as abas como grade bruta (linha 1 = índice 0), para planilhas com cabeçalho fora da primeira linha. */
export async function readWorkbook(buf: Uint8Array): Promise<{ name: string; grid: string[][] }[]> {
  const ctx = await openWorkbook(buf);
  const out: { name: string; grid: string[][] }[] = [];
  for (const el of ctx.wb.getElementsByTagName("sheet")) out.push({ name: el.getAttribute("name") ?? "", grid: await sheetGrid(ctx, el) });
  return out;
}
