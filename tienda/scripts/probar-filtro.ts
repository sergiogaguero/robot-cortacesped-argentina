/**
 * Prueba la IA de respuestas con una lista de casos. No envía ni guarda propuestas, pero cada caso consulta a la IA y gasta crédito.
 *
 *   npx tsx --conditions=react-server scripts/probar-filtro.ts casos.jsonl
 *
 * Usa la base y la clave de las variables de entorno: el catálogo, los textos y los modelos son los de esa base, con la IA general activada.
 * Cada renglón: {"id": 1, "mensajes": ["350 m2"], "modelo": "v1000" | "derivar" | null, "estado": "SIGUE" | "PASA" | "CIERRA"}
 * Entre un mensaje y el siguiente se da por enviada la propuesta.
 */
import { readFileSync } from "node:fs";
import { contextoDe } from "../src/lib/filter/context";
import { leer } from "../src/lib/filter/read";
import { pensar, type Mensaje, type Propuesta } from "../src/lib/filter/think";
import { slugify } from "../src/lib/format";
import { getSettingsFresh } from "../src/lib/settings";

type Caso = { id: number; mensajes: string[]; modelo: string | null; estado: string };

async function correr(c: Caso, contexto: Awaited<ReturnType<typeof contextoDe>>): Promise<string | null> {
  const charla: Mensaje[] = [];
  let modelo: string | null = null;
  let p: Propuesta | null = null;
  const agregar = (de: Mensaje["de"], texto: string) => charla.push({ de, texto, adjuntos: [], fecha: new Date(), porPersona: de === "nosotros" });
  for (const m of c.mensajes) {
    agregar("cliente", m);
    const r = await pensar(charla, contexto, leer);
    if (!r.ok) return `la IA falló (${r.falla})`;
    p = r;
    if (r.textos.includes("precio")) modelo = r.modelo;
    if (r.mensajes.length) agregar("nosotros", r.mensajes.join("\n\n"));
  }
  const errores: string[] = [];
  if (p!.estado !== c.estado) errores.push(`estado ${p!.estado}, se esperaba ${c.estado}`);
  const esperado = c.modelo === "derivar" ? null : c.modelo;
  if (esperado ? !slugify(modelo ?? "").endsWith(esperado) : modelo) errores.push(`modelo ${modelo ?? "ninguno"}, se esperaba ${esperado ?? "ninguno"}`);
  return errores.length ? `${errores.join("; ")} — ${p!.motivo}` : null;
}

async function main() {
  const archivo = process.argv[2];
  if (!archivo) throw new Error("Falta el archivo de casos");
  const casos = readFileSync(archivo, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Caso);
  const contexto = await contextoDe(await getSettingsFresh(), "Laura");
  let bien = 0;
  // De a cinco, para no chocar con el límite de consultas por minuto.
  for (let i = 0; i < casos.length; i += 5) {
    const tanda = casos.slice(i, i + 5);
    const res = await Promise.all(tanda.map((c) => correr(c, contexto)));
    res.forEach((e, j) => {
      if (e) console.log(`✗ ${tanda[j]!.id}: ${e}`);
      else bien++;
    });
  }
  console.log(`${bien} de ${casos.length} bien`);
  process.exit(bien === casos.length ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
