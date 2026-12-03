import { Badge } from "@/components/ui";

/** Indica si una variable de entorno está cargada, sin mostrar nunca su valor. */
export function EnvChip({ name, present, optional }: { name: string; present: boolean; optional?: boolean }) {
  return (
    <Badge tone={present ? "success" : optional ? "neutral" : "warning"} className="gap-1.5 font-mono">
      <span aria-hidden>{present ? "✓" : "✗"}</span>
      {name}
      <span className="sr-only">{present ? "configurada" : "sin configurar"}</span>
    </Badge>
  );
}
