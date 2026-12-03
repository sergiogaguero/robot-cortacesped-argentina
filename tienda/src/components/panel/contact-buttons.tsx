import { ExternalButton } from "@/components/ui";
import { whatsappLink } from "@/lib/format";

/** Botones de contacto rápido: llamar, email y WhatsApp con mensaje prearmado. */
export function ContactButtons({
  phone,
  email,
  waText,
  mailSubject,
  size = "sm",
  compact = false,
}: {
  phone?: string | null;
  email?: string | null;
  waText?: string;
  mailSubject?: string;
  size?: "sm" | "md";
  compact?: boolean;
}) {
  if (!phone && !email) return <span className="text-xs text-muted">Sin datos de contacto</span>;
  const mailto = email ? `mailto:${email}${mailSubject ? `?subject=${encodeURIComponent(mailSubject)}` : ""}` : null;
  return (
    <div className="flex flex-wrap gap-1.5 print:hidden">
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
