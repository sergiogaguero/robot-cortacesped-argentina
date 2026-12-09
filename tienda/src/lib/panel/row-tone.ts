/**
 * Color de fondo de una fila de tabla según el estado (sin dependencias de pantalla: se puede probar solo).
 * Usa el mismo tono que la etiqueta de estado, en versión suave, más una franja a la izquierda, para que
 * el estado se reconozca de un vistazo sin ir a buscar la etiqueta al final de la fila.
 */
import { LEAD_STATUS_TONE, ORDER_STATUS_TONE } from "@/lib/format";

type Tone = "info" | "warning" | "success" | "danger" | "neutral" | "accent";

// Clases escritas enteras a propósito: Tailwind solo genera las que encuentra completas en el código.
const ROW_TONE: Record<Tone, string> = {
  info: "bg-info-soft/40 hover:bg-info-soft/70 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-info",
  accent: "bg-accent-soft/40 hover:bg-accent-soft/70 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-accent",
  warning: "bg-warning-soft/50 hover:bg-warning-soft/80 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-warning",
  success: "bg-success-soft/40 hover:bg-success-soft/70 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-success",
  danger: "bg-danger-soft/40 hover:bg-danger-soft/70 [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-danger",
  neutral: "hover:bg-surface-2",
};

const rowClass = (tone: Tone | undefined) => (tone ? ROW_TONE[tone] : "");

export const leadRowClass = (status: string): string => rowClass(LEAD_STATUS_TONE[status]);
export const orderRowClass = (status: string): string => rowClass(ORDER_STATUS_TONE[status]);
