"use server";

import { revalidatePath } from "next/cache";
import { AI_FAILURE_MESSAGE } from "@/lib/ai/failure";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { db } from "@/lib/db";
import { marcarInicio } from "@/lib/filter/auto-core";
import { contextoDe, controlDe, ofertasDelCatalogo } from "@/lib/filter/context";
import { contestaSola } from "@/lib/filter/control";
import { TEXTOS } from "@/lib/filter/decide";
import { ofertaDe, type FilaModelo } from "@/lib/filter/models";
import { textoDePrueba } from "@/lib/filter/preview";
import { leer } from "@/lib/filter/read";
import { errorEnTextos } from "@/lib/filter/render";
import { pensar } from "@/lib/filter/think";
import { dayBoundAR, todayYmdAR } from "@/lib/panel/common";
import { getSettingsFresh, saveSettings } from "@/lib/settings";
import { settingsSchema, type Settings } from "@/lib/settings-schema";
import { checked, fail, num, ok, text, zodMessage, type ActionState } from "./form";

/** Admin → IA de respuestas. Todo queda en Auditoría con quién y cuándo. */

type Filtro = Settings["filter"];

const LABELS: Record<string, string> = { maxPerDay: "Máximo por día", waitSec: "Segundos de espera", maxPerChat: "Máximo por charla", reminderHours: "Horas para el recordatorio", hastaM2: "Hasta m²", detalle: "Ventajas", models: "Modelos" };

async function guardar(userId: string, accion: string, cambio: Partial<Record<keyof Filtro, unknown>>, mensaje: string): Promise<ActionState> {
  // Lectura nueva: no pisa un cambio que otra persona acaba de guardar.
  const actual = await getSettingsFresh();
  const parsed = settingsSchema.shape.filter.safeParse({ ...actual.filter, ...cambio });
  if (!parsed.success) return fail(zodMessage(parsed.error, LABELS));
  const nuevo: Settings = { ...actual, filter: parsed.data };
  const [antes, despues] = [controlDe(actual), controlDe(nuevo)];
  nuevo.filter.auto.since = marcarInicio(antes, despues, actual.filter.auto.since, new Date());
  await saveSettings(nuevo);
  // Donde deja de contestar sola, sus charlas salen de "IA atendiendo".
  const dejadas = (["FACEBOOK", "INSTAGRAM"] as const).filter((p) => contestaSola(antes, p) && !contestaSola(despues, p));
  if (dejadas.length) await db.socialConversation.updateMany({ where: { platform: { in: dejadas }, stage: "BOT" }, data: { stage: "NONE" } });
  const claves = Object.keys(cambio) as (keyof Filtro)[];
  const solo = (f: Filtro) => Object.fromEntries(claves.map((k) => [k, f[k]]));
  await audit(userId, accion, "settings", "filter", { before: solo(actual.filter), after: solo(parsed.data) } as never);
  revalidatePath("/admin/ia");
  revalidatePath("/panel/redes");
  return ok(mensaje);
}

/** Un mensaje suelto, como si empezara la charla. Anda con la IA de respuestas apagada: no guarda propuestas ni envía nada. */
export async function probarFiltro(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const mensaje = text(fd, "mensaje").slice(0, 1000);
  if (!mensaje) return fail("Escribí un mensaje para probar");
  const contexto = await contextoDe(await getSettingsFresh(), "Laura");
  const r = await pensar([{ de: "cliente", texto: mensaje, adjuntos: [], fecha: contexto.ahora, porPersona: false }], contexto, leer);
  return r.ok ? ok(textoDePrueba(r)) : fail(AI_FAILURE_MESSAGE[r.falla]);
}

const HORA = 60 * 60 * 1000;

export async function controlarIa(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const accion = text(fd, "accion");
  const ahora = Date.now();
  switch (accion) {
    case "prender": {
      const s = await getSettingsFresh();
      if (!s.ai.enabled) return fail(AI_FAILURE_MESSAGE.disabled);
      if (!env.anthropicKey) return fail(AI_FAILURE_MESSAGE.no_key);
      return guardar(user.id, "filter.on", { enabled: true, pausedUntil: null }, "La IA quedó prendida");
    }
    case "apagar":
      return guardar(user.id, "filter.off", { enabled: false, pausedUntil: null }, "La IA quedó apagada");
    case "pausar_1h":
      return guardar(user.id, "filter.pause", { pausedUntil: new Date(ahora + HORA).toISOString() }, "En pausa por 1 hora");
    case "pausar_maniana": {
      const maniana = dayBoundAR(todayYmdAR(new Date(ahora + 24 * HORA)))!;
      return guardar(user.id, "filter.pause", { pausedUntil: new Date(maniana.getTime() + 9 * HORA).toISOString() }, "En pausa hasta mañana a las 9");
    }
    case "pausar_manual":
      return guardar(user.id, "filter.pause", { pausedUntil: "manual" }, "En pausa hasta que la reanudes");
    case "reanudar":
      return guardar(user.id, "filter.resume", { pausedUntil: null }, "La IA volvió a trabajar");
    default:
      return fail("Acción desconocida");
  }
}

/** Interruptor "Respuesta automática". */
export async function activarAutomatica(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const enabled = text(fd, "activar") === "1";
  const { auto } = (await getSettingsFresh()).filter;
  return guardar(user.id, enabled ? "filter.auto_on" : "filter.auto_off", { auto: { ...auto, enabled } }, enabled ? "Respuesta automática activada" : "Respuesta automática desactivada: vuelve a proponer");
}

export async function guardarAutomatica(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const { auto } = (await getSettingsFresh()).filter;
  const cambio = {
    ...auto,
    channels: { FACEBOOK: checked(fd, "auto.FACEBOOK"), INSTAGRAM: checked(fd, "auto.INSTAGRAM") },
    schedule: text(fd, "schedule"),
    maxPerChat: num(fd, "maxPerChat"),
    approve: TEXTOS.filter((t) => checked(fd, `approve.${t}`)),
    reminder: checked(fd, "reminder"),
    reminderHours: num(fd, "reminderHours"),
  };
  return guardar(user.id, "filter.auto", { auto: cambio }, "Cambios guardados");
}

export async function guardarModeracion(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const canal = (n: string) => (checked(fd, n) ? "prueba" : "off");
  return guardar(
    user.id,
    "filter.moderation",
    { channels: { FACEBOOK: canal("FACEBOOK"), INSTAGRAM: canal("INSTAGRAM") }, maxPerDay: num(fd, "maxPerDay"), waitSec: num(fd, "waitSec"), answerQuestions: checked(fd, "answerQuestions") },
    "Cambios guardados",
  );
}

/** "neomow-l|L Pro · 2.000 m²" → producto y versión */
function fila(fd: FormData, i: string): FilaModelo | null {
  const [slug = "", ...version] = text(fd, `${i}.modelo`).split("|");
  const hastaM2 = num(fd, `${i}.hasta`);
  if (!slug && hastaM2 === undefined) return null;
  return { hastaM2: hastaM2 as number, slug, version: version.join("|") || null, detalle: text(fd, `${i}.detalle`) };
}

export async function guardarModelos(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const filas = Array.from({ length: 20 }, (_, i) => fila(fd, `f${i}`)).filter((f): f is FilaModelo => f != null);
  const chico = fila(fd, "chico");
  if (!filas.length) return fail("Cargá al menos un modelo");
  const catalogo = await ofertasDelCatalogo(await getSettingsFresh());
  for (const f of [...filas, ...(chico ? [chico] : [])]) {
    if (!f.slug) return fail(`Elegí el modelo para ${f.hastaM2} m²`);
    if (!f.hastaM2) return fail("A un modelo le faltan los m²");
    if (!ofertaDe(f, catalogo)) return fail(`El modelo para ${f.hastaM2} m² no está en el catálogo o no tiene precio`);
  }
  if (new Set(filas.map((f) => f.hastaM2)).size < filas.length) return fail("Hay dos modelos con los mismos m²");
  return guardar(user.id, "filter.models", { models: filas.sort((a, b) => a.hastaM2 - b.hastaM2), smaller: chico }, "Modelos guardados");
}

export async function guardarTextos(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const texts = Object.fromEntries(TEXTOS.map((t) => [t, text(fd, t).replace(/\r\n/g, "\n")])) as Filtro["texts"];
  const error = errorEnTextos(texts);
  if (error) return fail(error);
  return guardar(user.id, "filter.texts", { texts }, "Textos guardados");
}
