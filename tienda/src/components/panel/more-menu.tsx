"use client";

import { useEffect, useRef } from "react";
import { buttonClass, cn } from "@/components/ui";

/** Botón que despliega las opciones de uso ocasional. Se cierra al tocar afuera, con Escape o al elegir un enlace. */
export function MoreMenu({ label, ariaLabel, children, className, variant = "outline" }: { label: React.ReactNode; ariaLabel?: string; children: React.ReactNode; className?: string; variant?: "outline" | "ghost" }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const cerrar = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, []);
  return (
    <details
      ref={ref}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !ref.current?.open) return;
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a") && ref.current) ref.current.open = false;
      }}
    >
      <summary aria-label={ariaLabel} className={buttonClass(variant, "sm", "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}>
        {label}
      </summary>
      <div className={cn("absolute right-0 z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-[var(--radius)] border border-line bg-surface p-1.5 shadow-lg", className)}>{children}</div>
    </details>
  );
}
