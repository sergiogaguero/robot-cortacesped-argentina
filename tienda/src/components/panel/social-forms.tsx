"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Textarea } from "@/components/ui";
import { createSocialLead, importHistoryNow, pollCommentsNow, privateReplyComment, replySocialComment, sendSocialReply, setCommentHandled } from "@/lib/panel/social";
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
