"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/** Muestra un valor (URL de webhook, etc.) con botón para copiarlo. */
export function CopyField({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles: el usuario puede seleccionar el texto a mano
    }
  }
  return (
    <div className="flex items-stretch gap-2">
      <code className="min-w-0 flex-1 truncate rounded-[var(--radius-sm)] border border-line bg-surface-2 px-3 py-2 text-xs text-fg select-all">{value}</code>
      <Button type="button" variant="outline" size="sm" className="h-auto" onClick={copy} aria-live="polite">
        {copied ? "¡Copiado!" : label}
      </Button>
    </div>
  );
}
