"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import { ProductImage } from "./product-image";

/** Galería de fotos con miniaturas. */
export function Gallery({ images, name }: { images: { id: string; src: string; alt: string }[]; name: string }) {
  const [active, setActive] = useState(0);
  const current = images[active];
  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-[var(--radius)] border border-line bg-surface-2">
        <ProductImage src={current?.src} alt={current?.alt ?? name} loading="eager" className="p-6" />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2" aria-label="Fotos del producto">
          {images.map((img, i) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Ver foto ${i + 1} de ${images.length}`}
                aria-pressed={i === active}
                className={cn(
                  "block aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] border-2 bg-surface-2",
                  i === active ? "border-primary" : "border-line hover:border-muted",
                )}
              >
                <ProductImage src={img.src} alt="" className="p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
