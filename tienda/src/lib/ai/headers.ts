/**
 * Encabezados para llamar a la API de Anthropic. Una clave creada para toda la organización (sin un espacio
 * de trabajo elegido) exige además `anthropic-workspace-id`; con una clave de un espacio de trabajo no hace falta.
 */
export function anthropicHeaders(opts: { key: string; version: string; workspaceId: string }): Record<string, string> {
  const workspaceId = opts.workspaceId.trim();
  return {
    "content-type": "application/json",
    "x-api-key": opts.key,
    "anthropic-version": opts.version,
    ...(workspaceId ? { "anthropic-workspace-id": workspaceId } : {}),
  };
}
