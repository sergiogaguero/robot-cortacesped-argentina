// Campaña 11–31 de diciembre 2026: solo TerraMow V1000, fiestas y "distribuidores oficiales" (pedido del dueño, 11/12).
// Reemplaza todo lo que estaba programado desde el 11/12. Usa los videos nuevos media/clips/v1000-*.mp4.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const R = "scripts/media/reels";
const W = (d, n, j) => fs.writeFileSync(`${R}/${d}/${n}.json`, JSON.stringify(j, null, 1) + "\n");
const T = (text, size = "l", extra = {}) => ({ type: "title", size, text, ...extra });
const glow = { style: "glow" };
const clip = (c, from = 0) => ({ clip: c, from });
const V1000 = "src/assets/products/v1000.png";
const TRUST = { type: "trust", items: ["✓ Distribuidores oficiales", "✓ Envíos al país"] };
const end = (text) => ({ dur: 3.6, align: "center", bg: glow, center: [{ type: "logo" }, T(text, "s", { gap: 0.35 }), { type: "space", h: 10 }, { type: "wa", gap: 0.4 }, TRUST] });
const dur = (j) => j.scenes.reduce((a, s) => a + s.dur, 0);
const pista = (tema, desde, out, d) => execFileSync("node", ["scripts/media/pista.mjs", `media/musica/biblioteca/${tema}${fs.existsSync(`media/musica/biblioteca/${tema}.m4a`) ? ".m4a" : ".mp3"}`, out, String(desde), String(d)], { stdio: "inherit" });
const PIE = "Somos distribuidores oficiales de TerraMow: asesoramiento, garantía y envíos a todo el país.";
const TAGS = "#terramow #v1000 #robotcortacesped #jardin";

// ---------- REELS ----------
const reels = {
 "43-v1000-navidad": { title: "Navidad: regalate tiempo (V1000)", music: ["slow-burn", 0.4], scenes: [
  { dur: 2.6, at: 0.05, bg: clip("v1000-pileta", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "Navidad" }, T("Este año, <em>regalate tiempo.</em>", "xl")] },
  { dur: 3, bg: glow, product: V1000, productTop: 560, top: [T("TerraMow <em>V1000</em>", "l")], bottom: [{ type: "chips", items: ["Hasta 1200 m²", "Sin cables", "Triple cámara IA"], at: 0.5 }] },
  { dur: 2.8, bg: clip("v1000-cantero", 2), shade: "both", top: [T("Corta solo, <em>todos los días.</em>", "m")] },
  { dur: 2.6, bg: glow, align: "center", center: [{ type: "pill", text: "TerraMow" }, T("Somos distribuidores <em>oficiales.</em>", "l")] },
  end("Consultá disponibilidad <em>antes de Navidad.</em>") ],
  caption: `Este año, regalate tiempo 🎄\n\nEl TerraMow V1000 corta solo todos los días, sin cables enterrados: se orienta con tres cámaras e IA y llega hasta 1200 m².\n\n${PIE}\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n${TAGS} #navidad #fiestas` },
 "44-v1000-bordes": { title: "V1000: pegadito al cantero", music: ["headshot-glazin", 6.9], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("v1000-cantero", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "TerraMow V1000" }, T("Pegadito <em>al cantero.</em>", "xl")] },
  { dur: 2.6, bg: clip("v1000-cantero", 9), shade: "bottom", bottom: [T("Ve las plantas con <em>sus tres cámaras.</em>", "l")] },
  { dur: 3.2, bg: glow, center: [{ type: "ticks", items: ["Esquiva obstáculos en 3D", "Mapea el jardín solo, con IA", "Sin cable perimetral ni antena"] }] },
  end("Pedí el tuyo <em>por WhatsApp.</em>") ],
  caption: `Pegadito al cantero 🌿\n\nVideo real del TerraMow V1000: ve las plantas con sus tres cámaras, las esquiva y sigue cortando. Sin cable perimetral ni antena.\n\n${PIE}\n\nPrecio del día por WhatsApp (link en la bio).\n\n${TAGS}` },
 "45-v1000-pileta": { title: "V1000: vos en la pileta", music: ["show-up-get-paid", 9.5], scenes: [
  { dur: 2.6, at: 0.05, bg: clip("v1000-pileta", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "Verano" }, T("Vos en la pileta. <em>Él en el pasto.</em>", "xl")] },
  { dur: 2.6, bg: clip("v1000-pileta", 5), shade: "bottom", bottom: [T("Hasta <em>1200 m²</em> sin mover un dedo.", "l")] },
  { dur: 3, bg: glow, align: "center", center: [{ type: "counter", to: 54, prefix: "<", suffix: " dB", label: "No interrumpe ni la siesta" }] },
  end("Consultá disponibilidad <em>por WhatsApp.</em>") ],
  caption: `Vos en la pileta. Él en el pasto ☀️\n\nEl TerraMow V1000 corta hasta 1200 m² solo, a la hora que elijas desde la app, y casi no se escucha (menos de 54 dB).\n\n${PIE}\n\nPrecio del día por WhatsApp (link en la bio).\n\n${TAGS} #verano #pileta` },
 "46-v1000-regalo": { title: "¿Qué le regalás a la casa?", music: ["everything", 12.4], scenes: [
  { dur: 2.6, at: 0.05, bg: glow, align: "center", center: [{ type: "eyebrow", text: "Regalo de Navidad" }, T("¿Qué le regalás <em>a la casa?</em>", "xl")] },
  { dur: 3, bg: glow, product: V1000, productTop: 560, top: [T("Un TerraMow <em>V1000.</em>", "l")], bottom: [{ type: "chips", items: ["Corta solo", "Vuelve a cargarse", "Se maneja con la app"], at: 0.5 }] },
  { dur: 2.8, bg: clip("v1000-plantas", 3), shade: "both", top: [T("Y vos ganás tiempo <em>todo el verano.</em>", "m")] },
  end("Consultá disponibilidad <em>antes de Navidad.</em>") ],
  caption: `¿Qué le regalás a la casa esta Navidad? 🎁🎄\n\nUn TerraMow V1000: corta solo, vuelve a cargarse a la base y lo manejás desde el celular. Vos ganás tiempo todo el verano.\n\n${PIE}\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n${TAGS} #navidad #regalo` },
 "47-v1000-plantas": { title: "V1000: esquiva las plantas", music: ["zulu", 30.4], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("v1000-plantas", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "Video real" }, T("Esquiva <em>las plantas.</em>", "xl")] },
  { dur: 2.6, bg: clip("v1000-plantas", 13), shade: "bottom", bottom: [T("Y sigue cortando <em>alrededor.</em>", "l")] },
  { dur: 3.2, bg: glow, center: [{ type: "ticks", items: ["Triple cámara TerraVision™ 2.0", "Evasión de obstáculos 3D", "Pendientes de hasta 18°"] }] },
  end("Escribinos y <em>te asesoramos.</em>") ],
  caption: `Esquiva las plantas y sigue cortando 🌱\n\nEl TerraMow V1000 ve el jardín con tres cámaras (TerraVision™ 2.0), rodea los obstáculos en 3D y sube pendientes de hasta 18°.\n\n${PIE}\n\nPrecio del día por WhatsApp (link en la bio).\n\n${TAGS}` },
 "48-v1000-cerco": { title: "V1000: hasta el alambrado", music: ["show-up-get-paid", 30], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("v1000-cerco", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "TerraMow V1000" }, T("Hasta el <em>alambrado.</em>", "xl")] },
  { dur: 2.6, bg: clip("v1000-cerco", 5), shade: "bottom", bottom: [T("Corta los bordes <em>sin que lo guíes.</em>", "l")] },
  { dur: 2.8, bg: glow, align: "center", center: [{ type: "pill", text: "Distribuidores oficiales" }, T("Comprá con <em>garantía del fabricante.</em>", "m")] },
  end("Felices fiestas. <em>Escribinos.</em>") ],
  caption: `Hasta el alambrado 🌿\n\nEl TerraMow V1000 corta los bordes solo, sin que tengas que guiarlo ni enterrar cables.\n\n${PIE} ¡Felices fiestas! 🎄\n\nPrecio del día por WhatsApp (link en la bio).\n\n${TAGS} #fiestas` },
 "49-v1000-real": { title: "Así trabaja el V1000", music: ["everything", 30], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("v1000-pileta", 1), shade: "bottom", bottom: [{ type: "eyebrow", text: "Videos reales" }, T("Así trabaja <em>el V1000.</em>", "xl")] },
  { dur: 2, cut: true, bg: clip("v1000-cantero", 4), shade: "bottom", bottom: [T("Junto <em>a los canteros</em>", "l")] },
  { dur: 2, cut: true, bg: clip("v1000-plantas", 6), shade: "bottom", bottom: [T("Entre <em>las plantas</em>", "l")] },
  { dur: 2, cut: true, bg: clip("v1000-cerco", 2), shade: "bottom", bottom: [T("Al lado <em>del cerco</em>", "l")] },
  { dur: 2, cut: true, bg: clip("v1000-pileta", 6), shade: "bottom", bottom: [T("Alrededor <em>de la pileta</em>", "l")] },
  end("¿Va con tu jardín? <em>Escribinos.</em>") ],
  caption: `Así trabaja el TerraMow V1000 🎥\n\nVideos reales, sin efectos: junto a los canteros, entre las plantas, al lado del cerco y alrededor de la pileta.\n\n${PIE}\n\n¿Va con tu jardín? Escribinos por WhatsApp (link en la bio).\n\n${TAGS}` },
 "50-v1000-ano-nuevo": { title: "En 2027 no cortás más el pasto", music: ["headshot-glazin", 20], scenes: [
  { dur: 2.6, at: 0.05, bg: glow, align: "center", center: [{ type: "eyebrow", text: "Año nuevo" }, T("En 2027, <em>no cortás más el pasto.</em>", "xl")] },
  { dur: 2.8, bg: clip("v1000-pileta", 3), shade: "bottom", bottom: [T("Lo corta <em>el V1000.</em>", "l")] },
  { dur: 3, bg: glow, product: V1000, productTop: 560, top: [T("Distribuidores oficiales <em>de TerraMow</em>", "m")], bottom: [{ type: "chips", items: ["Hasta 1200 m²", "Sin cables", "IPX6"], at: 0.5 }] },
  end("Felices fiestas. <em>Escribinos.</em>") ],
  caption: `En 2027, no cortás más el pasto 🥂\n\nLo corta el TerraMow V1000: hasta 1200 m², sin cables y resistente al agua (IPX6).\n\n${PIE}\n\n¡Feliz año nuevo! Precio del día por WhatsApp (link en la bio).\n\n${TAGS} #añonuevo #fiestas` },
};

// ---------- HISTORIAS (video de 7 s con música) ----------
const st = (title, music, scene) => ({ title, format: "video", music, scenes: [{ dur: 7, ...scene }] });
const historias = {
 "52-v1000-oficiales": st("Distribuidores oficiales", ["everything", 25], { bg: glow, product: V1000, productTop: 640, top: [{ type: "pill", text: "TerraMow" }, T("Somos distribuidores <em>oficiales.</em>")], bottom: [{ type: "lead", text: "Asesoramiento, garantía y envíos a todo el país." }] }),
 "53-v1000-encuesta-m2": st("¿Hasta 1200 m²?", ["zulu", 91.4], { bg: glow, top: [{ type: "pill", text: "Respondé esta historia" }, T("¿Cuánto césped <em>tenés?</em>")], center: [{ type: "space", h: 140 }, { type: "chips", items: ["1 · Menos de 600 m²", "2 · De 600 a 1200 m²", "3 · Más de 1200 m²"] }], bottom: [{ type: "lead", text: "Hasta 1200 m², el V1000 lo corta solo." }] }),
 "54-v1000-camaras": st("Tres cámaras", ["headshot-glazin", 6.9], { bg: clip("v1000-plantas", 8), shade: "both", top: [{ type: "eyebrow", text: "TerraMow V1000" }, T("Ve el jardín con <em>tres cámaras.</em>")], bottom: [{ type: "lead", text: "Sin cables enterrados ni antenas: mapea solo con IA." }] }),
 "55-v1000-siesta": st("Corta mientras dormís la siesta", ["slow-burn", 40], { bg: clip("v1000-pileta", 2), shade: "both", top: [T("Corta mientras <em>dormís la siesta.</em>")], bottom: [{ type: "lead", text: "Menos de 54 dB. Elegís el horario desde la app." }] }),
 "56-v1000-fiestas": st("¿Lo querés para las fiestas?", ["show-up-get-paid", 9.5], { bg: glow, top: [{ type: "eyebrow", text: "Navidad" }, T("¿Lo querés <em>para las fiestas?</em>")], center: [{ type: "space", h: 60 }, { type: "lead", text: "Escribinos hoy y consultá disponibilidad y envío." }], bottom: [{ type: "wa" }] }),
 "57-feliz-navidad": st("¡Feliz Navidad!", ["everything", 12.4], { bg: glow, align: "center", center: [{ type: "logo" }, { type: "space", h: 30 }, T("¡Feliz <em>Navidad!</em>", "xl"), { type: "space", h: 30 }, { type: "lead", text: "Gracias por acompañarnos este año. Que disfrutes las fiestas en tu jardín." }] }),
 "58-v1000-lluvia": st("¿Tormenta de verano?", ["zulu", 30.4], { bg: clip("v1000-cerco", 3), shade: "both", top: [T("¿Tormenta de verano? <em>Está preparado.</em>")], bottom: [{ type: "lead", text: "Detecta la lluvia y es resistente al agua (IPX6)." }] }),
 "59-encuesta-2027": st("¿Qué hacés con el tiempo?", ["show-up-get-paid", 20], { bg: glow, top: [{ type: "pill", text: "Respondé esta historia" }, T("En 2027, ¿qué hacés con <em>el tiempo que ganás?</em>")], center: [{ type: "space", h: 140 }, { type: "chips", items: ["1 · Pileta", "2 · Asado", "3 · Siesta", "4 · Todo eso"] }], bottom: [{ type: "lead", text: "El pasto lo corta el V1000 😉" }] }),
 "60-feliz-2027": st("¡Feliz 2027!", ["slow-burn", 0.4], { bg: glow, align: "center", center: [{ type: "logo" }, { type: "space", h: 30 }, T("¡Feliz <em>2027!</em>", "xl"), { type: "space", h: 30 }, { type: "lead", text: "Gracias por elegirnos. Nos vemos el año que viene en tu jardín." }] }),
};

// ---------- CARRUSELES ----------
const car = (title, scenes) => ({ title, format: "carousel", size: [1080, 1350], scenes: scenes.map((s) => ({ dur: 3, ...s })) });
const paso = (n, t, title, lead) => ({ bg: glow, center: [{ type: "step", n, text: t }, T(title), { type: "space", h: 50 }, { type: "lead", text: lead }] });
const cta = (title, lead) => ({ bg: glow, align: "center", center: [{ type: "logo" }, T(title, "m"), { type: "space", h: 20 }, { type: "lead", text: lead }, { type: "space", h: 20 }, { type: "wa" }] });
const qa = (q, a, detail) => ({ bg: glow, center: [{ type: "qa", q, a, detail }] });
const carruseles = {
 "15-v1000-razones": car("5 razones para elegir el V1000", [
  { bg: clip("v1000-cantero", 3), shade: "dark", top: [{ type: "pill", text: "TerraMow V1000" }, T("5 razones para <em>elegirlo</em>")], bottom: [{ type: "lead", text: "Deslizá 👉" }] },
  paso("1", "Hasta 1200 m²", "Para jardines <em>grandes</em>", "Corta entre 80 y 120 m² por hora y vuelve solo a cargarse."),
  paso("2", "Triple cámara", "Ve el jardín <em>como vos</em>", "TerraVision™ 2.0 con IA: mapea solo, sin cable perimetral ni antena."),
  paso("3", "Obstáculos", "Esquiva <em>en 3D</em>", "Plantas, juguetes y mascotas: los ve y los rodea."),
  paso("4", "Silencio", "Menos de <em>54 dB</em>", "Puede cortar mientras dormís la siesta."),
  paso("5", "Lluvia", "Resistente <em>al agua</em>", "Detecta la lluvia y tiene protección IPX6."),
  cta("Distribuidores oficiales <em>de TerraMow</em>", "Escribinos y te asesoramos.") ]),
 "16-v1000-regalo": car("El regalo que trabaja todo el año", [
  { bg: glow, top: [{ type: "pill", text: "Navidad" }, T("El regalo que <em>trabaja todo el año</em>")], center: [{ type: "photo", src: V1000, height: 520 }], bottom: [{ type: "lead", text: "TerraMow V1000. Deslizá 👉" }] },
  paso("1", "Para la casa", "Nadie más <em>empuja la cortadora</em>", "Corta solo, los días y horarios que elijas."),
  paso("2", "Para las fiestas", "El jardín <em>siempre listo</em>", "Para el asado de Navidad y el brindis de Año Nuevo."),
  paso("3", "Para el verano", "Más tiempo <em>en la pileta</em>", "Y menos horas al sol cortando el pasto."),
  cta("Consultá disponibilidad <em>antes de Navidad</em>", "Distribuidores oficiales de TerraMow. Envíos a todo el país.") ]),
 "17-v1000-preguntas": car("TerraMow V1000: lo que nos preguntan", [
  { bg: glow, top: [{ type: "pill", text: "TerraMow V1000" }, T("Lo que más <em>nos preguntan</em>")], center: [{ type: "space", h: 60 }, { type: "photo", src: V1000, height: 420 }], bottom: [{ type: "lead", text: "Deslizá 👉" }] },
  qa("¿Necesita cable perimetral?", "No.", "Se orienta con tres cámaras e IA. Tampoco usa antena RTK."),
  qa("¿Hasta cuántos m² corta?", "Hasta 1200 m².", "Entre 80 y 120 m² por hora, según el jardín."),
  qa("¿Sube pendientes?", "Sí, hasta 18°.", "Equivale a un 32,5 % de inclinación."),
  qa("¿Y si llueve?", "Está preparado.", "Detecta la lluvia y tiene protección IPX6."),
  cta("¿Otra pregunta? <em>Escribinos.</em>", "Somos distribuidores oficiales de TerraMow.") ]),
};

// ---------- videos navideños del dueño (18/12): árbol de Navidad, V1000 con un duende arriba y el gato ----------
// Se reparten entre las piezas que faltan salir, cada una con una toma distinta.
reels["51-v1000-arbolito"] = { title: "El V1000 debajo del arbolito", music: ["christmas-mountain", 60], scenes: [
  { dur: 2.6, at: 0.05, bg: clip("nav-dia", 3), shade: "bottom", bottom: [{ type: "eyebrow", text: "Navidad en casa" }, T("Llegó el regalo <em>más esperado.</em>", "xl")] },
  { dur: 2.2, cut: true, bg: clip("nav-frente", 6), shade: "bottom", bottom: [T("Debajo <em>del arbolito.</em>", "l")] },
  { dur: 2.2, cut: true, bg: clip("nav-atardecer", 3), shade: "bottom", bottom: [T("Paseando <em>entre los regalos.</em>", "l")] },
  { dur: 2.2, cut: true, bg: clip("nav-gato", 0.5), shade: "bottom", bottom: [T("Y el gato, <em>tranquilo.</em>", "l")] },
  { dur: 3, bg: glow, product: V1000, productTop: 560, top: [T("TerraMow <em>V1000</em>", "l")], bottom: [{ type: "chips", items: ["Hasta 1200 m²", "Sin cables", "Triple cámara IA"], at: 0.5 }] },
  end("Pedilo para Navidad: <em>escribinos hoy.</em>") ],
  caption: `Llegó el regalo más esperado 🎄🎁

El TerraMow V1000 ya está debajo del arbolito. Después de las fiestas sale al jardín y corta solo hasta 1200 m², sin cables y con tres cámaras con IA.

${PIE}

Pedilo para Navidad: consultá disponibilidad y precio del día por WhatsApp (link en la bio).

${TAGS} #navidad #regalo` };
{
  const r = reels, hs = historias;
  Object.assign(r["46-v1000-regalo"].scenes[0], { bg: clip("nav-dia", 3), shade: "dark" });
  Object.assign(r["46-v1000-regalo"].scenes[2], { bg: clip("nav-frente", 6) });
  r["47-v1000-plantas"].scenes.splice(3, 0, { dur: 2.6, bg: clip("nav-pasa", 5), shade: "bottom", bottom: [T("Y en Navidad, <em>pasea entre los regalos.</em>", "l")] });
  Object.assign(r["48-v1000-cerco"].scenes[2], { bg: clip("nav-atardecer", 3), shade: "dark" });
  r["49-v1000-real"].scenes[4] = { dur: 2, cut: true, bg: clip("nav-frente", 8), shade: "bottom", bottom: [T("Y en Navidad, <em>entre los regalos</em>", "l")] };
  Object.assign(r["50-v1000-ano-nuevo"].scenes[0], { bg: clip("nav-luces-gato", 4), shade: "dark" });
  Object.assign(hs["56-v1000-fiestas"].scenes[0], { bg: clip("nav-frente", 2), shade: "both" });
  Object.assign(hs["57-feliz-navidad"].scenes[0], { bg: clip("nav-luces-gato", 0), shade: "dark" });
  Object.assign(hs["59-encuesta-2027"].scenes[0], { bg: clip("nav-dia", 6), shade: "dark" });
  Object.assign(hs["60-feliz-2027"].scenes[0], { bg: clip("nav-pasa", 3), shade: "dark" });
}

// ---------- música navideña (elegida por el dueño el 11/12, reemplaza los temas de arriba) ----------
const NAVIDAD = {
 "43-v1000-navidad": ["christmas-tunetank", 24], "44-v1000-bordes": ["happy-christmas-a", 4], "45-v1000-pileta": ["christmas-mountain", 1.5],
 "46-v1000-regalo": ["happy-christmas-b", 19.5], "47-v1000-plantas": ["christmas-tunetank", 61], "48-v1000-cerco": ["happy-christmas-a", 16],
 "49-v1000-real": ["christmas-mountain", 32], "50-v1000-ano-nuevo": ["happy-christmas-b", 1.5],
 "52-v1000-oficiales": ["happy-christmas-a", 4], "53-v1000-encuesta-m2": ["christmas-tunetank", 24], "54-v1000-camaras": ["christmas-mountain", 17],
 "55-v1000-siesta": ["happy-christmas-b", 40], "56-v1000-fiestas": ["happy-christmas-a", 30], "57-feliz-navidad": ["christmas-mountain", 1.5],
 "58-v1000-lluvia": ["christmas-tunetank", 70], "51-v1000-arbolito": ["christmas-mountain", 60], "59-encuesta-2027": ["happy-christmas-b", 60], "60-feliz-2027": ["happy-christmas-a", 50],
};
for (const [n, m] of Object.entries(NAVIDAD)) (reels[n] || historias[n]).music = m;

// ---------- escribir guiones y cortar música ----------
for (const [n, r] of Object.entries(reels)) { const { music, caption, ...j } = r; j.deco = "navidad"; j.audio = `media/musica/${n}.mp3`; W("videos", n, j); pista(music[0], music[1], j.audio, dur(j)); }
for (const [n, h] of Object.entries(historias)) { const { music, ...j } = h; j.deco = "navidad"; j.audio = `media/musica/${n}.mp3`; W("historias", n, j); pista(music[0], music[1], j.audio, dur(j)); }
for (const [n, c] of Object.entries(carruseles)) W("carruseles", n, { ...c, deco: "navidad" });

// ---------- calendario ----------
const at = (d, hm) => `2026-12-${String(d).padStart(2, "0")}T${hm}:00-03:00`;
const id = (d, k, n) => `2026-12-${String(d).padStart(2, "0")}-${k}-${n}`;
const posts = [];
const reel = (d, n) => { posts.push({ id: id(d, "reel", n), when: at(d, "19:30"), type: "reel", file: `reels/${n}.mp4`, caption: reels[n].caption, auto: true }); posts.push({ id: id(d, "historia-reel", n), when: at(d, "20:30"), type: "story", file: `reels/${n}.mp4`, auto: true }); };
const hist = (d, hm, n) => posts.push({ id: id(d, "historia", n), when: at(d, hm), type: "story", file: `historias/${n}.mp4`, auto: true });
const carr = (d, n, caption) => posts.push({ id: id(d, "carrusel", n), when: at(d, "11:00"), type: "carousel", files: Array.from({ length: carruseles[n].scenes.length }, (_, i) => `carruseles/${n}/${String(i + 1).padStart(2, "0")}.jpg`), caption, auto: true });
reel(11, "43-v1000-navidad");
hist(12, "11:00", "52-v1000-oficiales");
carr(13, "15-v1000-razones", `5 razones para elegir el TerraMow V1000 👉\n\nHasta 1200 m², triple cámara con IA (sin cable perimetral ni antena), esquiva obstáculos en 3D, menos de 54 dB y resistente al agua (IPX6).\n\nGuardalo 📌 ${PIE}\n\nPrecio del día por WhatsApp (link en la bio).\n\n${TAGS}`);
reel(14, "44-v1000-bordes");
hist(15, "13:00", "53-v1000-encuesta-m2");
reel(16, "45-v1000-pileta");
hist(17, "13:00", "54-v1000-camaras");
reel(18, "46-v1000-regalo");
hist(19, "11:00", "55-v1000-siesta");
reel(20, "51-v1000-arbolito");
carr(20, "16-v1000-regalo", `El regalo de Navidad que trabaja todo el año 🎁🎄\n\nCon un TerraMow V1000 nadie más empuja la cortadora, el jardín está listo para el asado de Navidad y el brindis de Año Nuevo, y vos ganás tiempo en la pileta.\n\n${PIE}\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n${TAGS} #navidad #regalo`);
reel(21, "47-v1000-plantas");
hist(22, "13:00", "56-v1000-fiestas");
reel(23, "48-v1000-cerco");
hist(24, "11:00", "57-feliz-navidad");
hist(26, "11:00", "58-v1000-lluvia");
reel(27, "49-v1000-real");
hist(28, "13:00", "59-encuesta-2027");
carr(29, "17-v1000-preguntas", `TerraMow V1000: lo que más nos preguntan 👉\n\nNo necesita cable perimetral, corta hasta 1200 m², sube pendientes de hasta 18° y está preparado para la lluvia (IPX6).\n\nGuardalo 📌 ${PIE}\n\n¿Otra pregunta? Escribinos por WhatsApp (link en la bio).\n\n${TAGS}`);
reel(30, "50-v1000-ano-nuevo");
hist(31, "11:00", "60-feliz-2027");
const cf = "social/calendario.json"; const c = JSON.parse(fs.readFileSync(cf, "utf8"));
const desde = Date.parse("2026-12-11T00:00:00-03:00");
c.posts = c.posts.filter((p) => Date.parse(p.when) < desde).concat(posts).sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
fs.writeFileSync(cf, JSON.stringify(c, null, 2) + "\n");
console.log("posts nuevos:", posts.length, "· total:", c.posts.length);
