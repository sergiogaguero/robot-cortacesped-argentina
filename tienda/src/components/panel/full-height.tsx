"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Ocupa exactamente el alto que queda de pantalla debajo de donde empieza, para que la página no tenga scroll
 * propio y solo se desplace lo de adentro (por ejemplo, los mensajes de un chat). Se recalcula al girar el
 * teléfono, al cambiar el tamaño de la ventana o cuando aparece el teclado.
 */
export function FullHeight({ children, bottomGap = 16 }: { children: React.ReactNode; bottomGap?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      setHeight(Math.max(320, Math.floor(viewport - top - bottomGap)));
    };
    fit();
    window.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("resize", fit);
    };
  }, [bottomGap]);

  return (
    <div ref={ref} data-fullheight="" className="flex min-h-0 flex-col" style={{ height: height ?? "calc(100dvh - 9rem)" }}>
      {children}
    </div>
  );
}
