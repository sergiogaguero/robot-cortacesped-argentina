"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Textarea } from "@/components/ui";
import { createSocialLead, pollCommentsNow, replySocialComment, sendSocialReply, setCommentHandled } from "@/lib/panel/social";
import { ActionForm, SubmitButton, useActionForm } from "./action-form";

/** Respuesta a un mensaje directo. */
export function SocialReplyForm({ conversationId, disabled, disabledReason }: { conversationId: string; disabled?: boolean; disabledReason?: string }) {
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
        <SubmitButton size="sm" pendingText="Enviando…" disabled={disabled}>
          Enviar
        </SubmitButton>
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

/** Respuesta a un comentario + marcar atendido / pendiente. */
export function CommentActions({ commentId, handled }: { commentId: string; handled: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Cancelar" : "Responder"}
        </Button>
        <ActionForm action={setCommentHandled} hideMessage className="inline-flex">
          <input type="hidden" name="commentId" value={commentId} />
          <input type="hidden" name="handled" value={handled ? "0" : "1"} />
          <SubmitButton size="sm" variant="ghost" pendingText="…">
            {handled ? "Marcar pendiente" : "Marcar atendido"}
          </SubmitButton>
        </ActionForm>
      </div>
      {open && (
        <ActionForm action={replySocialComment} resetOnSuccess className="space-y-2">
          <input type="hidden" name="commentId" value={commentId} />
          <Textarea name="text" required maxLength={1000} rows={2} placeholder="Tu respuesta pública…" />
          <SubmitButton size="sm" pendingText="Publicando…">
            Publicar respuesta
          </SubmitButton>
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
