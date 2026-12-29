"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { attentionAction, createSocialLead, importHistoryNow, pollCommentsNow, privateReplyComment, replySocialComment, requestAttention, sendSocialReply, setCommentHandled } from "@/lib/panel/social";
import { QuickReplyPicker, type QuickReplyData } from "./quick-replies";
import { ActionForm, SubmitButton, useActionForm } from "./action-form";

/** Respuesta a un mensaje directo. */
export function SocialReplyForm({
  conversationId,
  disabled,
  disabledReason,
  quick,
  name,
}: {
  conversationId: string;
  disabled?: boolean;
  disabledReason?: string;
  quick?: QuickReplyData;
  name?: string | null;
}) {
  return (
    <ActionForm action={sendSocialReply} resetOnSuccess className="space-y-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <Textarea
        name="text"
        required
        maxLength={1000}
        rows={3}
        disabled={disabled}
        placeholder={disabled ? disabledReason : "Escribí tu respuesta…"}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted">{disabled ? disabledReason : "Ctrl + Enter para enviar. Se envía desde la cuenta de la tienda."}</p>
        <div className="flex shrink-0 items-center gap-2">
          {quick && !disabled && <QuickReplyPicker data={quick} name={name} />}
          <SubmitButton size="sm" pendingText="Enviando…" disabled={disabled}>
            Enviar
          </SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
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

/** Barra de "Para atender" arriba de la charla: quién la tiene, tomarla, soltarla, resolverla o pedir atención. */
export function AttentionBar({
  conversationId,
  espera,
}: {
  conversationId: string;
  /** null = no está en la lista */
  espera: { motivo: string; hace: string; alta: boolean; tomadoPor: string | null; esMia: boolean } | null;
}) {
  const [pidiendo, setPidiendo] = useState(false);
  if (!espera) {
    return (
      <div className="border-b border-line px-5 py-2">
        {pidiendo ? (
          <ActionForm action={requestAttention} onResult={(r) => r?.ok && setPidiendo(false)} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="conversationId" value={conversationId} />
            <Input name="motivo" maxLength={120} placeholder="Motivo (opcional): quiere una demo…" aria-label="Motivo" className="min-w-48 flex-1" />
            <Select name="prioridad" defaultValue="HIGH" aria-label="Prioridad" className="w-auto">
              <option value="HIGH">Prioridad alta</option>
              <option value="MEDIUM">Prioridad media</option>
            </Select>
            <SubmitButton size="sm" pendingText="Avisando…">
              Avisar al equipo
            </SubmitButton>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPidiendo(false)}>
              Cancelar
            </Button>
          </ActionForm>
        ) : (
          <Button type="button" size="sm" variant="ghost" onClick={() => setPidiendo(true)}>
            Pedir atención
          </Button>
        )}
      </div>
    );
  }
  return (
    <ActionForm action={attentionAction} className="border-b border-line bg-warning-soft/40 px-5 py-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-fg">
          <strong>{espera.alta ? "Prioridad alta" : "Para atender"}</strong> · {espera.motivo} · {espera.hace}
          {espera.tomadoPor && ` · ${espera.esMia ? "Lo tenés vos" : `Lo tiene ${espera.tomadoPor}`}`}
        </p>
        <div className="flex flex-wrap gap-2">
          {espera.tomadoPor ? (
            <SubmitButton name="accion" value="soltar" size="sm" variant="ghost" pendingText="…">
              Soltar
            </SubmitButton>
          ) : (
            <SubmitButton name="accion" value="tomar" size="sm" pendingText="…">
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
    <ActionForm action={importHistoryNow} className="inline-flex flex-col items-end">
      <SubmitButton size="sm" variant="outline" pendingText="Trayendo… (puede tardar)">
        Traer conversaciones anteriores
      </SubmitButton>
    </ActionForm>
  );
}
