/**
 * Arma el bloque "system" del asistente del vendedor (sin dependencias: se puede probar solo).
 * El orden importa: primero el conocimiento de la tienda (con caché, porque no cambia entre preguntas) y
 * al final las instrucciones, para que la regla de alcance sea lo último que lee la IA.
 */
export type SystemBlock = { type: "text"; text: string; cache_control?: { type: "ephemeral" } };

export function assistantSystem(prompt: string, knowledge: string): SystemBlock[] {
  return [...(knowledge ? [{ type: "text" as const, text: knowledge, cache_control: { type: "ephemeral" as const } }] : []), { type: "text" as const, text: prompt }];
}
