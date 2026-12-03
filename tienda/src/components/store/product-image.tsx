import { cn } from "@/components/ui/cn";

/** Imagen de producto sobre fondo neutro (las fotos vienen con fondos variados). */
export function ProductImage({ src, alt, className, loading = "lazy" }: { src?: string | null; alt: string; className?: string; loading?: "lazy" | "eager" }) {
  if (!src) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.png" alt="" className="h-1/3 w-1/3 rounded-full object-contain opacity-40" />
        <span className="sr-only">{alt}</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={loading} decoding="async" className={cn("h-full w-full object-contain", className)} />;
}
