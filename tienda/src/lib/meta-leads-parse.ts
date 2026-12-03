/**
 * Mapeo de leads de Meta (webhook / API / CSV exportado) al formato del CRM. Funciones puras.
 */

export type MetaFieldData = { name: string; values?: string[] }[];

export type ParsedMetaLead = {
  name: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  productInterest: string | null;
};

const NAME_KEYS = ["full_name", "nombre_completo", "nombre y apellido", "nombre"];
const FIRST_KEYS = ["first_name", "nombre"];
const LAST_KEYS = ["last_name", "apellido"];
const EMAIL_KEYS = ["email", "correo_electrónico", "correo electrónico", "correo"];
const PHONE_KEYS = ["phone_number", "phone", "número_de_teléfono", "teléfono", "telefono", "whatsapp"];
const PRODUCT_KEYS = ["producto", "modelo", "product", "qué_modelo_te_interesa", "que_modelo_te_interesa"];
/** Columnas técnicas de un export de Meta que no son respuestas del formulario. */
const META_COLUMNS = new Set([
  "id", "created_time", "ad_id", "ad_name", "adset_id", "adset_name", "campaign_id", "campaign_name",
  "form_id", "form_name", "is_organic", "platform", "lead_status", "inbox_url",
]);

const norm = (s: string) => s.trim().toLowerCase();

export function parseFieldData(fields: MetaFieldData): ParsedMetaLead {
  const map = new Map(fields.map((f) => [norm(f.name), (f.values ?? []).join(", ").trim()]));
  const pick = (keys: string[]) => keys.map((k) => map.get(k)).find((v) => v) ?? null;
  const first = pick(FIRST_KEYS);
  const last = pick(LAST_KEYS);
  const name = pick(NAME_KEYS) ?? ([first, last].filter(Boolean).join(" ") || null);
  const email = pick(EMAIL_KEYS);
  const phone = pick(PHONE_KEYS)?.replace(/^p:/, "") ?? null;
  const productInterest = pick(PRODUCT_KEYS);
  const used = new Set([...NAME_KEYS, ...FIRST_KEYS, ...LAST_KEYS, ...EMAIL_KEYS, ...PHONE_KEYS, ...PRODUCT_KEYS]);
  const extra = [...map.entries()]
    .filter(([k, v]) => v && !used.has(k) && !META_COLUMNS.has(k))
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`);
  return { name, email: email?.toLowerCase() ?? null, phone, message: extra.length ? extra.join("\n") : null, productInterest };
}

/** CSV/TSV simple con comillas. Detecta separador (coma, punto y coma o tab). Quita BOM. */
export function parseDelimited(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\u0000/g, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delim = ["\t", ";", ","].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map(norm);
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/** Una fila del CSV exportado desde Meta Business Suite / Ads Manager → lead. */
export function csvRowToLead(row: Record<string, string>) {
  const fields = Object.entries(row).map(([name, v]) => ({ name, values: [v] }));
  const parsed = parseFieldData(fields);
  const id = row["id"]?.replace(/^l:/, "") || null;
  const created = row["created_time"] ? new Date(row["created_time"]) : null;
  return {
    ...parsed,
    externalId: id ? `meta:${id}` : null,
    campaign: row["campaign_name"] || null,
    adName: row["ad_name"] || null,
    formName: row["form_name"] || null,
    createdAt: created && !Number.isNaN(created.getTime()) ? created : undefined,
  };
}
