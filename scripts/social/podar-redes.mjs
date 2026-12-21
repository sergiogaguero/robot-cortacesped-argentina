// Solo en Vercel (VERCEL=1): saca de public/redes los archivos de publicaciones que ya salieron, para que el
// sitio publicado no pase el límite de tamaño de Vercel (el 18/12/2026 los deploys empezaron a fallar con ~695 MB
// de videos). Instagram descarga cada archivo solo al publicarlo, así que los viejos no hacen falta en el sitio.
// Se quedan: lo que usa una publicación que todavía no salió o está dentro de las 6 h de reintento, y todo lo que no
// figura en el calendario (por ejemplo el video promocional). En el repo no se borra nada.
import fs from "node:fs";
if (!process.env.VERCEL) process.exit(0);
const cal = JSON.parse(fs.readFileSync("social/calendario.json", "utf8"));
const corte = Date.now() - 8 * 3600e3;
const usados = new Map();
for (const p of cal.posts) for (const f of p.files || [p.file]) {
  const vivo = Date.parse(p.when) >= corte;
  usados.set(f, (usados.get(f) || false) || vivo);
}
let n = 0, bytes = 0;
for (const [f, vivo] of usados) {
  const ruta = `public/redes/${f}`;
  if (vivo || !fs.existsSync(ruta)) continue;
  bytes += fs.statSync(ruta).size; fs.rmSync(ruta); n++;
}
console.log(`podar-redes: ${n} archivos de publicaciones ya salidas fuera del deploy (${(bytes / 1048576).toFixed(0)} MB)`);
