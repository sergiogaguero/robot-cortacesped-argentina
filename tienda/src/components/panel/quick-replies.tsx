"use client";

import { renderQuickReply, type QuickReplyContext, type QuickReplyTemplate } from "@/lib/quick-replies";
import { whatsappLink } from "@/lib/format";
import { cn } from "@/components/ui";

export type QuickReplyData = { templates: QuickReplyTemplate[]; ctx: QuickReplyContext; seller?: string };

/**
 * Selector de respuesta rápida: completa el textarea del mismo formulario con la plantilla elegida
 * (con las variables ya reemplazadas). Se puede editar el texto antes de enviar.
 */
export function QuickReplyPicker({ data, name, className, target = "text" }: { data: QuickReplyData; name?: string | null; className?: string; target?: string }) {
  if (!data.templates.length) return null;
  return (
    <select
      aria-label="Respuesta rápida"
      defaultValue=""
      className={cn("h-8 max-w-56 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-xs text-fg", className)}
      onChange={(e) => {
        const t = data.templates.find((x) => x.id === e.target.value);
        const ta = e.currentTarget.form?.querySelector<HTMLTextAreaElement>(`textarea[name="${target}"]`);
        if (t && ta) {
          const text = renderQuickReply(t.body, data.ctx, { name, seller: data.seller });
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
          setter?.call(ta, text);
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          ta.focus();
        }
        e.target.value = "";
      }}
    >
      <option value="">⚡ Respuesta rápida…</option>
      {data.templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.title}
        </option>
      ))}
    </select>
  );
}

/** WhatsApp con una respuesta rápida: abre el chat con el texto ya escrito. */
export function WhatsAppQuickReply({ data, phone, name }: { data: QuickReplyData; phone: string; name?: string | null }) {
  if (!data.templates.length) return null;
  return (
    <select
      aria-label="WhatsApp con respuesta rápida"
      defaultValue=""
      className="h-8 max-w-60 rounded-[var(--radius-sm)] border border-line bg-surface px-2 text-sm text-fg print:hidden"
      onChange={(e) => {
        const t = data.templates.find((x) => x.id === e.target.value);
        if (t) window.open(whatsappLink(phone, renderQuickReply(t.body, data.ctx, { name, seller: data.seller })), "_blank", "noopener,noreferrer");
        e.target.value = "";
      }}
    >
      <option value="">💬 WhatsApp con plantilla…</option>
      {data.templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.title}
        </option>
      ))}
    </select>
  );
}
