"use client";

import { Button } from "@/components/ui";

export function PrintButton({ label = "Imprimir" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
