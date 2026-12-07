import { ExternalButton, LinkButton } from "@/components/ui";
import { whatsappLink } from "@/lib/format";

/** Botones de contacto rápido: llamar, email y WhatsApp con mensaje prearmado. */
export function ContactButtons({
  phone,
  email,
  waText,
  mailSubject,
  chatHref,
  size = "sm",
  compact = false,
}: {
  phone?: string | null;
  email?: string | null;
  waText?: string;
  mailSubject?: string;
  /** Link a la conversación de Instagram / Messenger en el panel (leads que entraron por redes). */
  chatHref?: string | null;
  size?: "sm" | "md";
  compact?: boolean;
}) {
  if (!phone && !email && !chatHref) return <span className="text-xs text-muted">Sin datos de contacto</span>;
  const mailto = email ? `mailto:${email}${mailSubject ? `?subject=${encodeURIComponent(mailSubject)}` : ""}` : null;
  return (
    <div className="flex flex-wrap gap-1.5 print:hidden">
      {chatHref && (
        <LinkButton href={chatHref} variant="outline" size={size} title="Abrir la conversación en Mensajes de redes">
          {compact ? "Responder" : "💬 Responder mensaje"}
        </LinkButton>
      )}
      {phone && (
        <ExternalButton href={`tel:${phone.replace(/[^\d+]/g, "")}`} variant="outline" size={size} title={`Llamar a ${phone}`}>
          {compact ? "Llamar" : "📞 Llamar"}
        </ExternalButton>
      )}
      {phone && (
        <ExternalButton href={whatsappLink(phone, waText)} variant="outline" size={size} title="Abrir WhatsApp con mensaje prearmado">
          {compact ? "WhatsApp" : "💬 WhatsApp"}
        </ExternalButton>
      )}
      {mailto && (
        <ExternalButton href={mailto} variant="outline" size={size} title={`Escribir a ${email}`}>
          {compact ? "Email" : "✉️ Email"}
        </ExternalButton>
      )}
    </div>
  );
}
