import Link from "next/link";
import { AiAuto, AiModels, AiModeration, AiSwitch, AiTexts, AiTry, AiWarnings } from "@/components/admin/ai-control";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import type { Tone } from "@/components/ui/badge";
import { capReached } from "@/lib/ai/cost";
import { monthSpentUsd } from "@/lib/ai/usage";
import { nombreContacto } from "@/lib/attention-core";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { controlDe, ofertasDelCatalogo } from "@/lib/filter/context";
import { contestaSola, enPausa, resumenEstado } from "@/lib/filter/control";
import { resumen, type ResultadoPropuesta } from "@/lib/filter/metrics";
import { usadasHoy } from "@/lib/filter/run";
import { timeAgo } from "@/lib/format";
import { monthStartAR } from "@/lib/panel/common";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "IA de respuestas" };
/** "Probar" espera a la IA. */
export const maxDuration = 60;

const DIAS = 30;
const ESTADO = { SIGUE: { label: "Sigue", tone: "info" }, PASA: { label: "Para una persona", tone: "warning" }, CIERRA: { label: "Solo precio", tone: "neutral" } } satisfies Record<string, { label: string; tone: Tone }>;
const RESULTADO: Record<ResultadoPropuesta, string> = { SIN_CAMBIOS: "Enviada sin cambios", EDITADA: "Enviada con cambios", DESCARTADA: "Descartada", OTRA: "Contestaron otra cosa", AUTOMATICA: "Enviada por la IA" };

export default async function AiControlPage() {
  await requireAdmin();
  const s = await getSettings();
  const ahora = new Date();
  const [catalogo, runs, ultimas, hoy, gastoTotal, gasto] = await Promise.all([
    ofertasDelCatalogo(s),
    db.filterRun.findMany({ where: { createdAt: { gte: new Date(ahora.getTime() - DIAS * 24 * 60 * 60 * 1000) }, state: { not: null } }, select: { state: true, result: true } }),
    db.filterRun.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { conversation: { select: { participantName: true, participantUsername: true } } },
    }),
    usadasHoy(),
    monthSpentUsd(),
    db.aiUsage.aggregate({ where: { feature: "filter", createdAt: { gte: monthStartAR() } }, _sum: { costUsd: true } }),
  ]);
  const r = resumen(runs.map((x) => ({ estado: x.state, resultado: x.result })));
  const cuantas = (e: keyof typeof ESTADO) => runs.filter((x) => x.state === e).length;
  const control = controlDe(s);
  const automatica = contestaSola(control, "FACEBOOK") || contestaSola(control, "INSTAGRAM");
  const solas = runs.filter((x) => x.result === "AUTOMATICA").length;

  return (
    <>
      <PageHeader title="IA de respuestas" description={automatica ? "Contesta sola hasta el precio y le pasa al equipo a quien sigue interesado." : "La IA propone y una persona decide."} />
      <div className="space-y-6">
        <AiWarnings s={s} hayClave={Boolean(env.anthropicKey)} topeAlcanzado={capReached(gastoTotal, s.ai.monthlyCapUsd)} />
        <AiSwitch prendida={s.filter.enabled} pausada={enPausa(s.filter, ahora)} automatica={automatica} estado={resumenEstado(control, ahora)} />
        <AiAuto f={s.filter} desde={control.desde} hasta={control.hasta} medidas={r.medidas} pct={r.pctSinCambios} />

        <AiTry />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Enviadas sin cambios" value={r.medidas ? `${r.pctSinCambios}%` : "—"} hint={r.medidas ? `${r.sinCambios} de ${r.medidas} en ${DIAS} días` : "Todavía no hay datos"} />
          <StatCard label="Para una persona" value={cuantas("PASA")} hint={`En ${DIAS} días`} />
          <StatCard label="Quedaron en el precio" value={cuantas("CIERRA")} hint={`En ${DIAS} días`} />
          <StatCard label="Gasto del mes" value={`US$ ${Number(gasto._sum.costUsd ?? 0).toFixed(2)}`} hint={`Hoy preparó ${hoy} de ${s.filter.maxPerDay}${solas ? ` · ${solas} salieron solas en ${DIAS} días` : ""}`} />
        </div>

        <Card>
          <CardHeader title="Últimas decisiones" />
          {ultimas.length ? (
            <ul className="divide-y divide-line">
              {ultimas.map((x) => (
                <li key={x.id}>
                  <Link href={`/panel/redes?c=${x.conversationId}`} className="block px-5 py-3 text-sm hover:bg-surface-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <strong className="text-fg">{nombreContacto(x.conversation)}</strong>
                      {x.state ? <Badge tone={ESTADO[x.state].tone}>{ESTADO[x.state].label}</Badge> : <Badge tone={x.failed ? "danger" : "neutral"}>{x.failed ? "Falló" : "En curso"}</Badge>}
                      <span className="text-xs text-muted">{timeAgo(x.createdAt)}</span>
                    </span>
                    <span className="mt-1 block text-muted">
                      {x.reason}
                      {x.model && ` · ${x.model}`}
                      {(x.state !== "PASA" || x.result === "AUTOMATICA") && x.result && ` · ${RESULTADO[x.result]}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Todavía no preparó respuestas" description="Cuando la prendas, acá vas a ver qué decidió en cada mensaje." />
          )}
        </Card>

        <AiModeration f={s.filter} />
        <AiModels f={s.filter} catalogo={catalogo} />
        <AiTexts f={s.filter} />
      </div>
    </>
  );
}
