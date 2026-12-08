/** Motivos por los que una llamada a la IA puede no dar resultado (sin acceso a la base: se usa en pruebas). */
export type AiFailure = "disabled" | "no_key" | "cap_reached" | "api_error" | "invalid_output";

export const AI_FAILURE_MESSAGE: Record<AiFailure, string> = {
  disabled: "La IA está apagada (Admin → Configuración → IA).",
  no_key: "Falta la clave ANTHROPIC_API_KEY en Vercel.",
  cap_reached: "Se alcanzó el tope mensual de IA. Subilo en Admin → Configuración → IA o esperá al mes que viene.",
  api_error: "La IA no respondió. Probá de nuevo en un momento.",
  invalid_output: "La IA respondió algo que no se pudo usar. Probá de nuevo.",
};
