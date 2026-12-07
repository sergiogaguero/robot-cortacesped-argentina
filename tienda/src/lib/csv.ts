/** Utilidades para exportar CSV (separador ";" y BOM para que Excel en castellano lo abra bien). */

/** Celda CSV, con protección contra inyección de fórmulas en Excel. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Respuesta de descarga con encabezado + filas. */
export function csvResponse(name: string, header: string[], rows: unknown[][]): Response {
  const csv = "﻿" + [header.map(csvCell).join(";"), ...rows.map((r) => r.map(csvCell).join(";"))].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
