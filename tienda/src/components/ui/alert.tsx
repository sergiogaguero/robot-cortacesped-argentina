import { cn } from "./cn";
import type { Tone } from "./badge";

const tones: Record<Tone, string> = {
  info: "border-info/30 bg-info-soft text-info",
  warning: "border-warning/30 bg-warning-soft text-warning",
  success: "border-success/30 bg-success-soft text-success",
  danger: "border-danger/30 bg-danger-soft text-danger",
  accent: "border-accent/30 bg-accent-soft text-accent",
  neutral: "border-line bg-surface-2 text-fg",
};

export function Alert({ tone = "info", className, ...props }: React.HTMLAttributes<HTMLDivElement> & { tone?: Tone }) {
  return <div role="status" className={cn("rounded-[var(--radius-sm)] border px-4 py-3 text-sm", tones[tone], className)} {...props} />;
}
