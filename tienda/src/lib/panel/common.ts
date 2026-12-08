/**
 * Helpers compartidos del panel de ventas (sin acceso a la base: se pueden usar en el navegador).
 */
import { z } from "zod";

/** Resultado de una server action usada con useActionState. */
export type ActionState =
  | {
      ok?: boolean;
      error?: string;
      message?: string;
      fieldErrors?: Record<string, string>;
      data?: Record<string, unknown>;
    }
  | undefined;

/** Texto opcional: "" → null. */
export const optStr = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

/** Número opcional desde un input (acepta coma decimal): "" → null. */
export const optNum = (opts: { min?: number; max?: number; int?: boolean } = {}) =>
  z.preprocess(
    (v) => {
      if (v == null) return null;
      if (typeof v === "number") return v;
      const t = String(v).trim();
      if (!t) return null;
      // "1.234,50" → 1234.5 ; "12.5" → 12.5
      return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    },
    (() => {
      let n = z.number({ invalid_type_error: "Número inválido" }).finite("Número inválido");
      if (opts.int) n = n.int("Tiene que ser un número entero");
      if (opts.min != null) n = n.min(opts.min, `Mínimo ${opts.min}`);
      if (opts.max != null) n = n.max(opts.max, `Máximo ${opts.max}`);
      return n.nullable();
    })(),
  );

/** Checkbox de formulario: presente → true. */
export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** FormData → objeto plano (descarta los campos internos de Next). */
export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** Convierte un error de zod en un estado con errores por campo. */
export function zodState(err: z.ZodError, fallback = "Revisá los datos marcados"): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".");
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  const first = err.issues[0];
  return { error: Object.keys(fieldErrors).length ? fallback : (first?.message ?? fallback), fieldErrors };
}

const AR_OFFSET = "-03:00";

/** Inicio del mes actual en hora de Argentina. */
export function monthStartAR(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit" }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  return new Date(`${y}-${m}-01T00:00:00${AR_OFFSET}`);
}

/** Fecha de hoy en Argentina, "AAAA-MM-DD". */
export function todayYmdAR(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** "AAAA-MM-DD" → inicio / fin de ese día en hora de Argentina. Devuelve null si es inválida. */
export function dayBoundAR(ymd: string | undefined, end = false): Date | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T${end ? "23:59:59.999" : "00:00:00"}${AR_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Primer nombre (para saludos). */
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "";

/** Lee un parámetro de búsqueda como string. */
export function sp(params: Record<string, string | string[] | undefined>, key: string): string {
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export const PRODUCT_STATUS_LABEL: Record<string, string> = { DRAFT: "Borrador", ACTIVE: "Activo", ARCHIVED: "Archivado" };
export const PRODUCT_STATUS_TONE: Record<string, "warning" | "success" | "neutral"> = { DRAFT: "warning", ACTIVE: "success", ARCHIVED: "neutral" };

export const CONTACT_TYPES = ["NOTE", "CALL", "EMAIL", "WHATSAPP"] as const;
export const ACTIVITY_LABEL: Record<string, string> = {
  STATUS_CHANGE: "Cambio de estado",
  NOTE: "Nota",
  EMAIL: "Email",
  CALL: "Llamada",
  WHATSAPP: "WhatsApp",
  SYSTEM: "Sistema",
};

/**
 * Decodifica un archivo CSV/TSV exportado de Meta. Los exports de Ads Manager a veces vienen
 * en UTF-16 (con BOM FF FE); el resto en UTF-8.
 */
export function decodeCsvBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  // UTF-16LE sin BOM: muchos bytes nulos en posiciones impares
  if (bytes.length > 8) {
    let zeros = 0;
    const n = Math.min(bytes.length, 400);
    for (let i = 1; i < n; i += 2) if (bytes[i] === 0) zeros++;
    if (zeros > n / 4) return new TextDecoder("utf-16le").decode(bytes);
  }
  return new TextDecoder("utf-8").decode(bytes);
}
