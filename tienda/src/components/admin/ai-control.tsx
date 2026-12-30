import { ActionForm } from "@/components/admin/action-form";
import { Alert, Card, CardBody, CardHeader, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { controlarIa, guardarModelos, guardarModeracion, guardarTextos, probarFiltro } from "@/lib/admin/ai-control-actions";
import { TEXTOS } from "@/lib/filter/decide";
import { TEXTO_AYUDA } from "@/lib/filter/defaults";
import { ofertaDe, type FilaModelo, type Oferta } from "@/lib/filter/models";
import type { Settings } from "@/lib/settings-schema";

type Filtro = Settings["filter"];

const BOTONES = {
  prender: { label: "Prender", variant: "primary" },
  reanudar: { label: "Reanudar", variant: "primary" },
  apagar: { label: "Apagar", variant: "danger" },
  pausar_1h: { label: "Pausar 1 hora", variant: "outline" },
  pausar_maniana: { label: "Pausar hasta mañana a las 9", variant: "outline" },
  pausar_manual: { label: "Pausar hasta que la reanude", variant: "outline" },
} as const;

/** Interruptor y pausa: arriba de todo, con un toque desde el celular. */
export function AiSwitch({ prendida, pausada, estado }: { prendida: boolean; pausada: boolean; estado: string }) {
  const acciones: (keyof typeof BOTONES)[] = !prendida ? ["prender"] : pausada ? ["reanudar", "apagar"] : ["apagar", "pausar_1h", "pausar_maniana", "pausar_manual"];
  return (
    <Card>
      <CardHeader title={estado} description="Prepara la respuesta de cada mensaje y la muestra en la charla. Al cliente no le llega nada hasta que alguien del equipo toque Enviar." />
      <CardBody>
        <div className="flex flex-wrap items-start gap-2">
          {acciones.map((a) => (
            <ActionForm key={a} action={controlarIa} inline submitLabel={BOTONES[a].label} pendingLabel="…" submitVariant={BOTONES[a].variant}>
              <input type="hidden" name="accion" value={a} />
            </ActionForm>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

/** Un mensaje de ejemplo, con lo que está guardado. No le llega a nadie. */
export function AiTry() {
  return (
    <Card>
      <CardHeader title="Probar" description="Escribí un mensaje como si fueras un cliente y mirá qué contestaría. Funciona aunque la IA de respuestas esté apagada y no le llega a nadie. Gasta un poco de crédito." />
      <CardBody>
        <ActionForm action={probarFiltro} submitLabel="Probar" pendingLabel="Pensando…" submitVariant="outline">
          <Field label="Mensaje del cliente" htmlFor="probar-mensaje" hint="Cada prueba es una charla nueva, con Laura como nombre de ejemplo. Usa los textos y modelos guardados.">
            <Textarea id="probar-mensaje" name="mensaje" rows={2} maxLength={1000} required className="min-h-16" placeholder="Hola, precio para 350 m2" />
          </Field>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function AiModeration({ f }: { f: Filtro }) {
  return (
    <Card>
      <CardHeader title="Dónde y cuánto trabaja" />
      <CardBody>
        <ActionForm action={guardarModeracion}>
          <div className="space-y-3">
            <Checkbox name="FACEBOOK" defaultChecked={f.channels.FACEBOOK === "prueba"} label="Messenger" hint="Propone respuestas en los mensajes de Messenger." />
            <Checkbox name="INSTAGRAM" defaultChecked={f.channels.INSTAGRAM === "prueba"} label="Instagram" hint="Propone respuestas en los mensajes de Instagram." />
            <Checkbox name="answerQuestions" defaultChecked={f.answerQuestions} label="Contestar dudas antes del precio" hint="Con lo que figura en el catálogo y en las instrucciones de la IA. Apagado, las dudas quedan para una persona." />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Máximo por día" htmlFor="maxPerDay" hint="Cuántas respuestas prepara como mucho, para cuidar el gasto.">
              <Input id="maxPerDay" name="maxPerDay" type="number" min={10} max={1000} defaultValue={f.maxPerDay} />
            </Field>
            <Field label="Segundos de espera" htmlFor="waitSec" hint="Por si la persona escribe en varios mensajes seguidos. Hasta 25.">
              <Input id="waitSec" name="waitSec" type="number" min={0} max={25} defaultValue={f.waitSec} />
            </Field>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

const clave = (o: { slug: string; version: string | null }) => (o.version ? `${o.slug}|${o.version}` : o.slug);

function FilaDeModelo({ id, f, catalogo, titulo }: { id: string; f: FilaModelo | null; catalogo: Oferta[]; titulo: string }) {
  const falta = f && !ofertaDe(f, catalogo);
  return (
    <fieldset className="grid gap-3 rounded-[var(--radius-sm)] border border-line p-3 sm:grid-cols-[120px_1fr]">
      <legend className="px-1 text-xs font-semibold text-muted">{titulo}</legend>
      <Field label="Hasta m²" htmlFor={`${id}.hasta`}>
        <Input id={`${id}.hasta`} name={`${id}.hasta`} type="number" min={10} defaultValue={f?.hastaM2 ?? ""} />
      </Field>
      <Field label="Modelo" htmlFor={`${id}.modelo`} error={falta ? "No está en el catálogo o no tiene precio: esas consultas quedan para una persona." : undefined}>
        <Select id={`${id}.modelo`} name={`${id}.modelo`} defaultValue={f ? clave(f) : ""}>
          <option value="">Ninguno</option>
          {falta && <option value={clave(f)}>{f.version ?? f.slug} (no está)</option>}
          {catalogo.map((o) => (
            <option key={clave(o)} value={clave(o)}>
              {o.nombre} · US$ {o.precio.toLocaleString("es-AR")}
              {o.enStock ? "" : " · sin stock"}
            </option>
          ))}
        </Select>
      </Field>
      {id !== "chico" && (
        <Field label="Ventajas para el mensaje" htmlFor={`${id}.detalle`} className="sm:col-span-2">
          <Input id={`${id}.detalle`} name={`${id}.detalle`} maxLength={300} defaultValue={f?.detalle ?? ""} />
        </Field>
      )}
    </fieldset>
  );
}

export function AiModels({ f, catalogo }: { f: Filtro; catalogo: Oferta[] }) {
  return (
    <Card>
      <CardHeader title="Qué modelo recomienda" description="Lo decide esta tabla, no la IA. El precio sale siempre del catálogo. Con más m² que el último, la consulta queda para una persona." />
      <CardBody>
        <ActionForm action={guardarModelos} submitLabel="Guardar modelos">
          <div className="space-y-4" key={JSON.stringify([f.models, f.smaller])}>
            {[...f.models, null].slice(0, 20).map((m, i) => (
              <FilaDeModelo key={i} id={`f${i}`} f={m} catalogo={catalogo} titulo={m ? `Modelo ${i + 1}` : "Agregar otro"} />
            ))}
            <FilaDeModelo id="chico" f={f.smaller} catalogo={catalogo} titulo="Si pide uno más chico" />
          </div>
          <p className="text-xs text-muted">Para sacar un modelo, borrá los m² y elegí “Ninguno”.</p>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function AiTexts({ f }: { f: Filtro }) {
  return (
    <Card>
      <CardHeader
        title="Textos"
        description="Lo que propone en cada caso. Lo que va entre llaves se completa solo: {nombre}, {saludo}, {m2}, {modelo}, {m2_max}, {precio}, {detalle}, {link}, {chico}, {chico_m2}, {precio_chico}, {whatsapp}."
      />
      <CardBody>
        <ActionForm action={guardarTextos} submitLabel="Guardar textos">
          {TEXTOS.filter((t) => t !== "respuesta").map((t) => (
            <Field key={t} label={TEXTO_AYUDA[t]} htmlFor={`t-${t}`}>
              <Textarea id={`t-${t}`} name={t} rows={t === "precio" ? 4 : 2} maxLength={1000} defaultValue={f.texts[t]} required className="min-h-16" />
            </Field>
          ))}
          <input type="hidden" name="respuesta" value={f.texts.respuesta} />
        </ActionForm>
      </CardBody>
    </Card>
  );
}

export function AiWarnings({ s, hayClave, topeAlcanzado }: { s: Settings; hayClave: boolean; topeAlcanzado: boolean }) {
  const avisos = [
    !s.ai.enabled && "La IA general está apagada. Activala en Admin → Configuración → IA.",
    !hayClave && "Falta la clave ANTHROPIC_API_KEY en Vercel. Sin la clave no puede preparar respuestas.",
    topeAlcanzado && "Se alcanzó el tope de gasto del mes. Se cambia en Admin → Configuración → IA.",
  ].filter((a): a is string => Boolean(a));
  return avisos.map((a) => (
    <Alert key={a} tone="warning">
      {a}
    </Alert>
  ));
}
