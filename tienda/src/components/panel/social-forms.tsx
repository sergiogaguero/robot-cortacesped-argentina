"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { attentionAction, createSocialLead, discardProposal, iaEnCharla, importHistoryNow, marcarTodosLeidos, pollCommentsNow, privateReplyComment, replySocialComment, requestAttention, sendSocialReply, setCommentHandled } from "@/lib/panel/social";
import { QuickReplyPicker, type QuickReplyData } from "./quick-replies";
import { ActionForm, SubmitButton, useActionForm } from "./action-form";
import { menuItem } from "./menu-item";
import { MoreMenu } from "./more-menu";

export type Propuesta = { runId: string; texto: string; motivo: string };

/** Copia el texto y abre la bandeja de Meta. Devuelve false si el navegador no dejó copiar. */
async function copiarYAbrir(texto: string, url: string): Promise<boolean> {
  let copiado = true;
  try {
    // Primero copiar: con la pestaña nueva adelante, el navegador ya no lo permite.
    await navigator.clipboard.writeText(texto);
  } catch {
    copiado = false;
  }
  if (copiado) window.open(url, "_blank", "noopener,noreferrer");
  return copiado;
}

/** Un solo cuadro para responder. Si la IA preparó una respuesta, ya viene escrita: se envía así, se cambia o se descarta. */
export function SocialReplyForm({
  conversationId,
  inboxUrl,
  charlaDirecta,
  porSuite,
  motivoSuite,
  quick,
  name,
  propuesta,
}: {
  conversationId: string;
  inboxUrl: string;
  /** inboxUrl abre esta charla, no la bandeja entera */
  charlaDirecta: boolean;
  /** No se puede enviar desde acá: se copia y se pega en Business Suite */
  porSuite: boolean;
  motivoSuite: string;
  quick?: QuickReplyData;
  name?: string | null;
  /** Respuesta que preparó la IA para el último mensaje */
  propuesta?: Propuesta | null;
}) {
  const caja = useRef<HTMLTextAreaElement>(null);
  const [texto, setTexto] = useState(propuesta?.texto ?? "");
  /** La propuesta de la que salió lo escrito */
  const [base, setBase] = useState<Propuesta | null>(propuesta ?? null);
  const [vista, setVista] = useState(propuesta?.runId);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [rechazado, setRechazado] = useState(false);

  const sinTocar = !texto.trim() || (base != null && texto === base.texto);
  // Llegó otra propuesta, o la que había ya no sirve: se cambia solo si la persona no escribió nada.
  if (vista !== propuesta?.runId) {
    setVista(propuesta?.runId);
    if (sinTocar) {
      setTexto(propuesta?.texto ?? "");
      setBase(propuesta ?? null);
    }
  }
  const usar = (p: Propuesta) => {
    setTexto(p.texto);
    setBase(p);
    caja.current?.focus();
  };
  const vaciar = () => {
    setTexto("");
    setBase(null);
  };
  const copiar = async () => {
    const ok = await copiarYAbrir(texto.trim(), inboxUrl);
    if (!ok) caja.current?.select();
    setAviso(ok ? { ok, texto: charlaDirecta ? "Copiado. Pegá y enviá en la charla que se abrió." : `Copiado. En Business Suite, abrí la charla${name ? ` de ${name}` : ""}, pegá y enviá.` } : { ok, texto: "El navegador no dejó copiar. El texto quedó seleccionado: copialo a mano." });
  };
  const otra = propuesta && base?.runId !== propuesta.runId && !sinTocar;
  const suite = porSuite || rechazado;

  return (
    <div className="space-y-2">
      {base && (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-xs text-muted">
            <strong className="text-fg">Propuesta de la IA</strong> · {base.motivo}
          </p>
          <ActionForm action={discardProposal} hideMessage onResult={(r) => r?.ok && vaciar()}>
            <input type="hidden" name="conversationId" value={conversationId} />
            <input type="hidden" name="runId" value={base.runId} />
            <SubmitButton size="sm" variant="ghost" pendingText="…">
              Descartar
            </SubmitButton>
          </ActionForm>
        </div>
      )}
      {otra && (
        <Button type="button" size="sm" variant="ghost" onClick={() => usar(propuesta)}>
          Usar la propuesta de la IA
        </Button>
      )}
      <ActionForm
        action={sendSocialReply}
        className="space-y-2"
        onResult={(r) => {
          if (r?.ok) vaciar();
          else setRechazado(Boolean(r?.error?.startsWith("Meta rechazó")));
        }}
      >
        <input type="hidden" name="conversationId" value={conversationId} />
        {base && <input type="hidden" name="runId" value={base.runId} />}
        {base && texto === base.texto && <input type="hidden" name="directo" value="1" />}
        <Textarea
          ref={caja}
          name="text"
          required
          maxLength={1000}
          rows={Math.min(8, Math.max(3, texto.split("\n").length + Math.floor(texto.length / 90)))}
          value={texto}
          aria-label="Tu respuesta"
          placeholder="Escribí tu respuesta…"
          onChange={(e) => {
            // Una respuesta rápida reemplaza todo: ya no es la propuesta de la IA.
            const tecleado = Boolean((e.nativeEvent as InputEvent).inputType);
            setTexto(e.target.value);
            setAviso(null);
            if (!e.target.value.trim() || !tecleado) setBase(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || !texto.trim()) return;
            if (porSuite) void copiar();
            else e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {quick ? <QuickReplyPicker data={quick} name={name} /> : <span />}
          <div className="flex flex-wrap gap-2">
            {suite && (
              <Button type="button" size="sm" variant={porSuite ? "primary" : "outline"} disabled={!texto.trim()} onClick={copiar}>
                Copiar y abrir Business Suite
              </Button>
            )}
            {!porSuite && (
              <SubmitButton size="sm" pendingText="Enviando…" disabled={!texto.trim()}>
                Enviar
              </SubmitButton>
            )}
          </div>
        </div>
      </ActionForm>
      <p role="status" className={aviso ? "text-sm font-medium text-fg" : "text-xs text-muted"}>
        {aviso?.texto ?? (porSuite ? motivoSuite : "")}
      </p>
    </div>
  );
}

/** Deja a la vista el último mensaje al abrir la charla o cuando entra otro. */
export function ScrollToEnd({ ultimo }: { ultimo?: string }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const lista = ref.current?.parentElement;
    if (!lista) return;
    let alFinal = true;
    const bajar = () => {
      if (alFinal) lista.scrollTop = lista.scrollHeight;
    };
    const mirar = () => {
      alFinal = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
    };
    // Si el cuadro para responder crece, el último mensaje sigue a la vista.
    const tamano = new ResizeObserver(bajar);
    tamano.observe(lista);
    lista.addEventListener("scroll", mirar, { passive: true });
    return () => {
      tamano.disconnect();
      lista.removeEventListener("scroll", mirar);
    };
  }, [ultimo]);
  return <li ref={ref} aria-hidden className="h-0" />;
}

export function MarkAllReadButton({ hasta }: { hasta: number }) {
  return (
    <ActionForm action={marcarTodosLeidos} hideMessage>
      <input type="hidden" name="hasta" value={hasta} />
      <SubmitButton size="sm" variant="outline" pendingText="Marcando…">
        <span className="sm:hidden">Marcar leídos</span>
        <span className="hidden sm:inline">Marcar todos como leídos</span>
      </SubmitButton>
    </ActionForm>
  );
}

/** Mientras la IA prepara la respuesta, vuelve a pedir la página cada 5 segundos, un minuto como mucho. */
export function ProposalWait() {
  const router = useRouter();
  const [vueltas, setVueltas] = useState(0);
  useEffect(() => {
    if (vueltas >= 12) return;
    const t = setTimeout(() => {
      router.refresh();
      setVueltas(vueltas + 1);
    }, 5000);
    return () => clearTimeout(t);
  }, [router, vueltas]);
  return vueltas < 12 ? <p className="mb-3 text-xs text-muted">La IA está preparando una respuesta…</p> : null;
}

function LeadLink() {
  const { state } = useActionForm();
  const leadId = state?.data?.leadId;
  if (typeof leadId !== "string") return null;
  return (
    <Link href={`/panel/leads/${leadId}`} className="ml-2 text-sm font-semibold text-primary underline">
      Ver lead
    </Link>
  );
}

export function CreateSocialLeadButton({ conversationId }: { conversationId: string }) {
  return (
    <ActionForm action={createSocialLead} hideMessage className="inline-flex items-center">
      <input type="hidden" name="conversationId" value={conversationId} />
      <SubmitButton size="sm" variant="outline" pendingText="Creando…">
        Crear lead
      </SubmitButton>
      <LeadLink />
    </ActionForm>
  );
}

/** Lo que no se usa en cada mensaje: pedir ayuda, soltar, resolver y frenar la IA. */
export function ChatMenu({
  conversationId,
  enLista,
  tomada,
  sinResponder,
  ia,
  perfil,
}: {
  conversationId: string;
  enLista: boolean;
  tomada: boolean;
  sinResponder: boolean;
  /** null = la respuesta automática no corre en esta red */
  ia: boolean | null;
  perfil?: string;
}) {
  if (enLista && !tomada && ia === null && !perfil) return null;
  const accion = (valor: string, texto: string) => (
    <ActionForm action={attentionAction}>
      <input type="hidden" name="conversationId" value={conversationId} />
      <SubmitButton name="accion" value={valor} size="sm" variant="ghost" className={menuItem} pendingText="…">
        {texto}
      </SubmitButton>
    </ActionForm>
  );
  return (
    <MoreMenu label="Más" ariaLabel="Más opciones de la charla" variant="ghost">
      {perfil && (
        <a href={perfil} target="_blank" rel="noopener noreferrer" className={menuItem}>
          Ver perfil de Instagram ↗
        </a>
      )}
      {enLista && tomada && accion("soltar", "Soltar para que la tome otro")}
      {!enLista && sinResponder && accion("resolver", "No hace falta responder")}
      {ia !== null && (
        <ActionForm action={iaEnCharla}>
          <input type="hidden" name="conversationId" value={conversationId} />
          <input type="hidden" name="contesta" value={ia ? "0" : "1"} />
          <SubmitButton size="sm" variant="ghost" className={menuItem} pendingText="…">
            {ia ? "Que no conteste la IA" : "Devolver a la IA"}
          </SubmitButton>
        </ActionForm>
      )}
      {!enLista && (
        <ActionForm action={requestAttention} className="space-y-2 border-t border-line p-3 first:border-t-0">
          <input type="hidden" name="conversationId" value={conversationId} />
          <p className="text-sm font-medium text-fg">Pedir ayuda al equipo</p>
          <Input name="motivo" maxLength={120} placeholder="Motivo (opcional)" aria-label="Motivo" />
          <Select name="prioridad" defaultValue="HIGH" aria-label="Prioridad">
            <option value="HIGH">Prioridad alta</option>
            <option value="MEDIUM">Prioridad media</option>
          </Select>
          <SubmitButton size="sm" pendingText="Avisando…">
            Avisar
          </SubmitButton>
        </ActionForm>
      )}
    </MoreMenu>
  );
}

/** Franja de una charla que espera a una persona: quién la tiene, tomarla o darla por resuelta. */
export function AttentionBar({ conversationId, motivo, hace, alta, tomadoPor }: { conversationId: string; motivo: string; hace: string; alta: boolean; tomadoPor: string | null }) {
  return (
    <ActionForm action={attentionAction} className="border-b border-line bg-warning-soft/40 px-4 py-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg">
          <strong>
            {alta && "Prioridad alta · "}
            {motivo}
          </strong>{" "}
          · {hace}
          {tomadoPor && ` · ${tomadoPor}`}
        </p>
        <div className="flex gap-2">
          {!tomadoPor && (
            <SubmitButton name="accion" value="tomar" size="sm" variant="outline" pendingText="…">
              Lo tomo yo
            </SubmitButton>
          )}
          <SubmitButton name="accion" value="resolver" size="sm" variant="outline" pendingText="…">
            Resuelto
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}

/** Respuesta pública, respuesta privada (mensaje directo) y marcar atendido / pendiente. */
export function CommentActions({
  commentId,
  handled,
  canPrivate,
  quick,
  name,
}: {
  commentId: string;
  handled: boolean;
  canPrivate?: boolean;
  quick?: QuickReplyData;
  name?: string | null;
}) {
  const [open, setOpen] = useState<"" | "public" | "private">("");
  const toggle = (k: "public" | "private") => setOpen(open === k ? "" : k);
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant={open === "public" ? "secondary" : "outline"} onClick={() => toggle("public")} aria-expanded={open === "public"}>
          {open === "public" ? "Cancelar" : "Responder"}
        </Button>
        {canPrivate && (
          <Button type="button" size="sm" variant={open === "private" ? "secondary" : "outline"} onClick={() => toggle("private")} aria-expanded={open === "private"}>
            {open === "private" ? "Cancelar" : "Responder por privado"}
          </Button>
        )}
        <ActionForm action={setCommentHandled} hideMessage className="inline-flex">
          <input type="hidden" name="commentId" value={commentId} />
          <input type="hidden" name="handled" value={handled ? "0" : "1"} />
          <SubmitButton size="sm" variant="ghost" pendingText="…">
            {handled ? "Marcar pendiente" : "Marcar atendido"}
          </SubmitButton>
        </ActionForm>
      </div>
      {open === "public" && (
        <ActionForm action={replySocialComment} resetOnSuccess className="space-y-2">
          <input type="hidden" name="commentId" value={commentId} />
          <Textarea name="text" required maxLength={1000} rows={2} placeholder="Tu respuesta pública…" />
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton size="sm" pendingText="Publicando…">
              Publicar respuesta
            </SubmitButton>
            {quick && <QuickReplyPicker data={quick} name={name} />}
          </div>
        </ActionForm>
      )}
      {open === "private" && (
        <ActionForm action={privateReplyComment} resetOnSuccess className="space-y-2">
          <input type="hidden" name="commentId" value={commentId} />
          <Textarea name="text" required maxLength={1000} rows={4} placeholder="Mensaje directo para esta persona (ej. el precio y el link)…" />
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton size="sm" pendingText="Enviando…">
              Enviar por privado
            </SubmitButton>
            {quick && <QuickReplyPicker data={quick} name={name} />}
            <span className="text-xs text-muted">Meta permite un solo mensaje privado por comentario, dentro de los 7 días.</span>
          </div>
        </ActionForm>
      )}
    </div>
  );
}

export function PollCommentsButton() {
  return (
    <ActionForm action={pollCommentsNow} className="inline-flex flex-col items-end">
      <SubmitButton size="sm" variant="outline" pendingText="Buscando…">
        Buscar comentarios nuevos
      </SubmitButton>
    </ActionForm>
  );
}

export function ImportHistoryButton() {
  return (
    <ActionForm action={importHistoryNow}>
      <SubmitButton size="sm" variant="ghost" className={menuItem} pendingText="Trayendo… (puede tardar)">
        Traer conversaciones anteriores
      </SubmitButton>
    </ActionForm>
  );
}
