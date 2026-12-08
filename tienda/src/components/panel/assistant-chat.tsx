"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Alert, Button, cn } from "@/components/ui";
import { toSegments, type ChatItem } from "@/lib/assistant/format-core";
import { askAssistantAction, cancelAssistantAction, confirmAssistantAction, newAssistantConversation } from "@/lib/panel/assistant";

export type { ChatItem };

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

/** Propuesta del asistente: no se hace nada hasta que la persona toca Confirmar. */
function ActionCard({ item }: { item: Extract<ChatItem, { kind: "action" }> }) {
  const [confirmState, confirm, confirming] = useActionState(confirmAssistantAction, undefined);
  const [cancelState, cancel, cancelling] = useActionState(cancelAssistantAction, undefined);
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
            {item.status === "CONFIRMED" ? `Hecho${item.result ? `: ${item.result}` : ""}` : item.status === "FAILED" ? `No se pudo: ${item.result ?? "error"}` : "Cancelada"}
          </p>
        )}
        {error && item.status === "PENDING" && <p className="mt-2 text-xs text-danger">{error}</p>}
      </div>
    </li>
  );
}

export function AssistantChat({ items, name, maxChars }: { items: ChatItem[]; name: string; maxChars: number }) {
  const [state, ask, asking] = useActionState(askAssistantAction, undefined);
  const [, reset, resetting] = useActionState(newAssistantConversation, undefined);
  const [draft, setDraft] = useState("");
  /** Pregunta recién enviada, para mostrarla mientras llega la respuesta */
  const [sent, setSent] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length, asking]);

  function send(question: string) {
    const q = question.trim();
    if (!q || asking) return;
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
    <div className="flex flex-col rounded-[var(--radius-md)] border border-line bg-surface-2">
      <div className="max-h-[60dvh] min-h-[280px] overflow-y-auto p-4">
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
                <ActionCard key={`a-${m.id}`} item={m} />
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

      {state?.error && !asking && (
        <Alert tone="danger" className="mx-4 mb-3">
          {state.error}
        </Alert>
      )}

      <form
        className="flex items-end gap-2 border-t border-line bg-surface p-3"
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
          placeholder="Escribí tu pregunta… (Enter para enviar)"
          className="min-h-[44px] flex-1 resize-none rounded-[var(--radius-sm)] border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-primary"
        />
        <Button type="submit" disabled={asking || !draft.trim()} aria-busy={asking}>
          {asking ? "Pensando…" : "Enviar"}
        </Button>
      </form>

      {!empty && (
        <div className="flex justify-end border-t border-line px-3 py-2">
          <button
            type="button"
            disabled={asking || resetting}
            onClick={() => {
              if (window.confirm("¿Borrar esta conversación y empezar una nueva?")) startTransition(() => reset(new FormData()));
            }}
            className="text-xs text-muted hover:text-fg disabled:opacity-50"
          >
            Nueva conversación
          </button>
        </div>
      )}
    </div>
  );
}
