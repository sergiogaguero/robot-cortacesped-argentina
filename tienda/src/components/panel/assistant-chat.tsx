"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert, Button, cn } from "@/components/ui";
import { mergeDictation, toSegments, type ChatItem } from "@/lib/assistant/format-core";
import type { ActionState } from "@/lib/panel/common";
import { askAssistantAction, cancelAssistantAction, confirmAssistantAction, newAssistantConversation } from "@/lib/panel/assistant";

export type { ChatItem };

/** Lo mínimo que se usa del reconocimiento de voz del navegador (Chrome y Safari lo exponen con prefijo). */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const DICTATION_ERROR: Record<string, string> = {
  "not-allowed": "El navegador no tiene permiso para usar el micrófono. Habilitalo para este sitio y probá de nuevo.",
  "service-not-allowed": "El dictado por voz está desactivado en este dispositivo.",
  "audio-capture": "No se encontró un micrófono.",
  network: "No se pudo conectar con el servicio de dictado. Revisá la conexión.",
};

const noSubscribe = () => () => {};

const SUGGESTIONS = ["¿Qué tengo pendiente hoy?", "Leads sin contactar", "Mensajes sin responder"];

/** Texto del asistente: solo se vuelven enlaces las rutas del panel de ventas (ver toSegments). */
function AssistantText({ text }: { text: string }) {
  return (
    <>
      {toSegments(text).map((s, i) =>
        s.type === "link" ? (
          <Link key={i} href={s.href} className="font-medium text-primary underline underline-offset-2">
            {s.text}
          </Link>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  return (
    <li className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap break-words rounded-[var(--radius-md)] px-4 py-2.5 text-sm leading-relaxed",
          role === "user" ? "bg-primary text-primary-fg" : "border border-line bg-surface text-fg",
        )}
      >
        {children}
      </div>
    </li>
  );
}

type OnChanged = () => Promise<void> | void;
type ServerAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Corre la acción y después avisa para que se vuelva a cargar la conversación (lo usa el panel desplegable). */
const thenRefresh =
  (action: ServerAction, onChanged?: OnChanged): ServerAction =>
  async (prev, fd) => {
    const result = await action(prev, fd);
    await onChanged?.();
    return result;
  };

/** Propuesta del asistente: no se hace nada hasta que la persona toca Confirmar. */
function ActionCard({ item, onChanged }: { item: Extract<ChatItem, { kind: "action" }>; onChanged?: OnChanged }) {
  const [confirmState, confirm, confirming] = useActionState(thenRefresh(confirmAssistantAction, onChanged), undefined);
  const [cancelState, cancel, cancelling] = useActionState(thenRefresh(cancelAssistantAction, onChanged), undefined);
  const busy = confirming || cancelling;
  const run = (fn: (fd: FormData) => void) => {
    const fd = new FormData();
    fd.set("actionId", item.id);
    startTransition(() => fn(fd));
  };
  const error = confirmState?.error ?? cancelState?.error;
  /** Acciones que no se pueden deshacer: se marcan en rojo. */
  const destructive = item.type === "borrar_lead";
  return (
    <li className="flex justify-start">
      <div className="w-full max-w-[85%] rounded-[var(--radius-md)] border border-line bg-surface p-4 text-sm">
        <p className={cn("text-[11px] font-semibold uppercase tracking-wider", destructive ? "text-danger" : "text-muted")}>{destructive ? "Acción propuesta · no se puede deshacer" : "Acción propuesta"}</p>
        <p className="mt-1 whitespace-pre-wrap break-words font-medium text-fg">{item.summary}</p>
        {item.status === "PENDING" ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={destructive ? "danger" : "primary"} disabled={busy} aria-busy={confirming} onClick={() => run(confirm)}>
              {confirming ? "Haciendo…" : destructive ? "Sí, borrar" : "Confirmar"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(cancel)}>
              Cancelar
            </Button>
            <span className="text-xs text-muted">No se hizo todavía.</span>
          </div>
        ) : (
          <p className={cn("mt-2 text-xs", item.status === "CONFIRMED" ? "text-success" : item.status === "FAILED" ? "text-danger" : "text-muted")}>
            {item.status === "CONFIRMED" ? (
              // El resultado puede traer el enlace a la ficha recién creada (solo se abren rutas del panel).
              <AssistantText text={item.result ? `Hecho: ${item.result}` : "Hecho"} />
            ) : item.status === "FAILED" ? (
              `No se pudo: ${item.result ?? "error"}`
            ) : (
              "Cancelada"
            )}
          </p>
        )}
        {error && item.status === "PENDING" && <p className="mt-2 text-xs text-danger">{error}</p>}
      </div>
    </li>
  );
}

export function AssistantChat({
  items,
  name,
  maxChars,
  onChanged,
  variant = "page",
}: {
  items: ChatItem[];
  name: string;
  maxChars: number;
  /** Se llama después de cada pregunta o acción, para recargar la conversación cuando no la trae la página */
  onChanged?: OnChanged;
  /** "drawer": ocupa todo el alto del panel desplegable; "fill": ocupa todo el alto de su contenedor, con borde */
  variant?: "page" | "drawer" | "fill";
}) {
  const [state, ask, asking] = useActionState(thenRefresh(askAssistantAction, onChanged), undefined);
  const [, reset, resetting] = useActionState(thenRefresh(newAssistantConversation, onChanged), undefined);
  const drawer = variant === "drawer";
  /** Ocupa todo el alto disponible: solo se desplazan los mensajes */
  const fill = drawer || variant === "fill";
  const [draft, setDraft] = useState("");
  /** Pregunta recién enviada, para mostrarla mientras llega la respuesta */
  const [sent, setSent] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Dictado por voz: lo hace el navegador (gratis). Si no lo soporta, el botón no aparece.
  const canDictate = useSyncExternalStore(noSubscribe, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length, asking]);

  useEffect(() => () => recRef.current?.abort(), []);

  function toggleDictation() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    const base = draft;
    rec.lang = "es-AR";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      // Lo dictado queda en la caja para revisarlo: no se envía solo.
      setDraft(mergeDictation(base, said, maxChars));
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") setDictationError(DICTATION_ERROR[e.error] ?? "No se pudo usar el dictado por voz.");
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    recRef.current = rec;
    setDictationError(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      setDictationError("No se pudo iniciar el dictado por voz.");
    }
  }

  function send(question: string) {
    const q = question.trim();
    if (!q || asking) return;
    recRef.current?.stop();
    setSent(q);
    setDraft("");
    const fd = new FormData();
    fd.set("q", q);
    startTransition(() => ask(fd));
  }

  // La pregunta recién enviada solo se muestra mientras se espera: después ya viene en `messages`.
  const pendingQuestion = asking ? sent : null;
  const empty = items.length === 0 && !pendingQuestion;

  return (
    <div className={cn("flex flex-col overflow-hidden bg-surface-2", fill ? "h-full min-h-0" : "", drawer ? "" : "rounded-[var(--radius-md)] border border-line")}>
      <div className={cn("overflow-y-auto overscroll-contain p-4", fill ? "min-h-0 flex-1" : "max-h-[60dvh] min-h-[280px]")}>
        {empty ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-muted">{name ? `Hola, ${name}. ` : ""}¿En qué te ayudo?</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-fg hover:border-primary hover:text-primary">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((m) =>
              m.kind === "action" ? (
                <ActionCard key={`a-${m.id}`} item={m} onChanged={onChanged} />
              ) : (
                <Bubble key={m.id} role={m.role}>
                  {m.role === "assistant" ? <AssistantText text={m.text} /> : m.text}
                </Bubble>
              ),
            )}
            {pendingQuestion && <Bubble role="user">{pendingQuestion}</Bubble>}
            {asking && (
              <li className="flex justify-start" role="status" aria-live="polite">
                <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-sm text-muted">
                  <span className="flex gap-1" aria-hidden="true">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
                  </span>
                  El asistente está pensando… puede tardar hasta un minuto.
                </div>
              </li>
            )}
          </ul>
        )}
        <div ref={endRef} />
      </div>

      {listening && (
        <p className="mx-4 mb-2 text-xs text-muted" role="status">
          Escuchando… hablá y después revisá el texto antes de enviar.
        </p>
      )}
      {dictationError && (
        <Alert tone="warning" className="mx-4 mb-3">
          {dictationError}
        </Alert>
      )}
      {state?.error && !asking && (
        <Alert tone="danger" className="mx-4 mb-3">
          {state.error}
        </Alert>
      )}

      {/* El texto ocupa todo el ancho y los botones van abajo: así se escribe cómodo también en el celular. */}
      <form
        className="space-y-2 border-t border-line bg-surface p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <label htmlFor="assistant-q" className="sr-only">
          Tu pregunta
        </label>
        <textarea
          id="assistant-q"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
          rows={2}
          maxLength={maxChars}
          placeholder="Escribí tu pregunta…"
          className="block max-h-32 min-h-[52px] w-full resize-none rounded-[var(--radius-sm)] border border-line bg-bg px-3 py-2 text-base text-fg outline-none focus:border-primary sm:text-sm"
        />
        <div className="flex items-center gap-2">
          {canDictate && (
            <button
              type="button"
              onClick={toggleDictation}
              disabled={asking}
              aria-pressed={listening}
              aria-label={listening ? "Detener el dictado" : "Dictar la pregunta por voz"}
              title={listening ? "Detener el dictado" : "Dictar la pregunta por voz"}
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-lg disabled:opacity-50",
                listening ? "border-danger bg-danger text-white" : "border-line bg-surface text-fg hover:border-primary",
              )}
            >
              <span aria-hidden="true">{listening ? "■" : "🎤"}</span>
            </button>
          )}
          {!empty && (
            <button
              type="button"
              disabled={asking || resetting}
              onClick={() => {
                if (window.confirm("¿Limpiar el chat? Se borra esta conversación con el asistente.")) startTransition(() => reset(new FormData()));
              }}
              className="rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium text-muted hover:text-danger disabled:opacity-50"
            >
              {resetting ? "Limpiando…" : "🗑 Limpiar chat"}
            </button>
          )}
          <span className="hidden text-xs text-muted lg:inline">Enter para enviar · Shift + Enter para otra línea</span>
          <Button type="submit" disabled={asking || !draft.trim()} aria-busy={asking} className="ml-auto">
            {asking ? "Pensando…" : "Enviar"}
          </Button>
        </div>
      </form>

    </div>
  );
}
