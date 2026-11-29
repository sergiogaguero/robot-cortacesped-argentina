// Campaña 1–14 de diciembre 2026: guiones, música y calendario.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const R = "scripts/media/reels";
const W = (d, n, j) => fs.writeFileSync(`${R}/${d}/${n}.json`, JSON.stringify(j, null, 1) + "\n");
const T = (text, size = "l", extra = {}) => ({ type: "title", size, text, ...extra });
const glow = { style: "glow" };
const clip = (c, from = 0) => ({ clip: c, from });
const end = (text) => ({ dur: 3.6, align: "center", bg: glow, center: [{ type: "logo" }, T(text, "s", { gap: 0.35 }), { type: "space", h: 10 }, { type: "wa", gap: 0.4 }, { type: "trust" }] });
const dur = (j) => j.scenes.reduce((a, s) => a + s.dur, 0);
const pista = (tema, desde, out, d) => execFileSync("node", ["scripts/media/pista.mjs", `media/musica/biblioteca/${tema}.m4a`, out, String(desde), String(d)], { stdio: "inherit" });

// ---------- REELS ----------
const reels = {
 "37-neomow-l-versiones": { title: "Neomow L en tres versiones", music: ["zulu", 91.4], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("campo-pendiente", 2), shade: "bottom", bottom: [{ type: "eyebrow", text: "Hookii Neomow L" }, T("Ahora en <em>tres versiones.</em>", "xl")] },
  { dur: 3, bg: glow, align: "center", center: [{ type: "photo", src: "src/assets/products/neomow-l-pro.jpg", height: 620 }, { type: "space", h: 30 }, T("LiDAR 3D + IA, <em>sin cable perimetral.</em>", "m")] },
  { dur: 3.4, bg: glow, center: [T("¿Cuánto césped <em>tenés?</em>", "m"), { type: "space", h: 40 }, { type: "bars", items: [{ label: "L SE", value: 800, display: "800 m²" }, { label: "L", value: 1200, display: "1200 m²" }, { label: "L Pro", value: 2000, display: "2000 m²", hi: true }] }] },
  { dur: 2.8, bg: clip("campo-pendiente", 9), shade: "both", top: [T("Las tres suben pendientes <em>de hasta 27°.</em>", "m")] },
  end("Te decimos cuál te conviene <em>por WhatsApp.</em>") ],
  caption: "Hookii Neomow L, ahora en tres versiones 🌿\n\n🟢 L SE: hasta 800 m²\n🟢 L: hasta 1200 m²\n🟢 L Pro: hasta 2000 m²\n\nLas tres con LiDAR 3D + visión con IA, sin cable perimetral ni antena, y pendientes de hasta 27°.\n\n¿Cuál va con tu jardín? Mandanos los m² y te pasamos el precio del día por WhatsApp (link en la bio).\n\n#hookii #neomow #robotcortacesped #jardin #lidar" },
 "38-vacaciones-diciembre": { title: "Te vas de vacaciones, el pasto no", music: ["show-up-get-paid", 9.5], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("pasto-alto", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "Vacaciones" }, T("Te vas <em>dos semanas…</em>", "xl")] },
  { dur: 2.6, bg: clip("pasto-alto", 14), shade: "bottom", bottom: [T("…y el pasto <em>no se toma vacaciones.</em>", "l")] },
  { dur: 3, bg: clip("quinta", 1), shade: "both", top: [T("El robot corta solo <em>mientras no estás.</em>", "m")] },
  { dur: 3.2, bg: glow, center: [{ type: "ticks", items: ["Programás días y horarios desde la app", "Vuelve solo a la base a cargarse", "Volvés y el jardín está cortado"] }] },
  end("Consultá disponibilidad <em>por WhatsApp.</em>") ],
  caption: "Te vas de vacaciones. El pasto no 🌱\n\nCon un robot cortacésped programás los días y horarios desde la app, vuelve solo a cargarse y cuando volvés el jardín está cortado.\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n#vacaciones #verano #robotcortacesped #jardin #casainteligente" },
 "39-calor-diciembre": { title: "Con 35° no da para cortar el pasto", music: ["headshot-glazin", 6.9], scenes: [
  { dur: 2.6, at: 0.05, bg: glow, align: "center", center: [{ type: "counter", to: 35, suffix: "°", label: "y vos con la cortadora al sol" }] },
  { dur: 2.8, bg: clip("noche", 2), shade: "bottom", bottom: [T("Él corta <em>cuando baja el sol.</em>", "l")] },
  { dur: 3.4, bg: glow, center: [{ type: "ticks", items: ["Elegís el horario desde la app", "Silencioso: no molesta a los vecinos", "Corta poquito y seguido: el pasto aguanta mejor el calor"] }] },
  end("Consultá disponibilidad <em>por WhatsApp.</em>") ],
  caption: "Con 35° no da para cortar el pasto ☀️\n\nEl robot corta a la hora que elijas, también cuando baja el sol. Es silencioso y corta poquito y seguido, así el césped aguanta mejor el calor.\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n#verano #calor #robotcortacesped #jardin #cesped" },
 "40-feriado": { title: "Feriado: vos descansás, él corta", music: ["slow-burn", 0.4], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("pies-arriba", 0), shade: "bottom", bottom: [{ type: "eyebrow", text: "8 de diciembre" }, T("Feriado. <em>Pies arriba.</em>", "xl")] },
  { dur: 2.8, bg: clip("pies-arriba", 4), shade: "bottom", bottom: [T("Vos descansás. <em>Él corta.</em>", "l")] },
  { dur: 3, bg: clip("pasada", 0), shade: "both", top: [T("Sin cables, sin empujar, <em>sin ruido.</em>", "m")] },
  end("Escribinos y te ayudamos <em>a elegir.</em>") ],
  caption: "Feriado: vos descansás, él corta 😎🌿\n\nSin cables, sin empujar nada y casi sin ruido. El robot cortacésped trabaja solo y vos aprovechás el día.\n\nEscribinos por WhatsApp y te ayudamos a elegir el modelo para tu jardín (link en la bio).\n\n#feriado #robotcortacesped #jardin #verano #relax" },
 "41-videos-reales": { title: "Videos reales, sin efectos", music: ["everything", 12.4], scenes: [
  { dur: 2.4, at: 0.05, bg: clip("gato", 2), shade: "bottom", bottom: [{ type: "eyebrow", text: "Videos reales" }, T("Sin efectos. <em>Así trabajan.</em>", "xl")] },
  { dur: 2.2, cut: true, bg: clip("campo-pendiente", 5), shade: "bottom", bottom: [T("En <em>pendiente</em>", "l")] },
  { dur: 2.2, cut: true, bg: clip("sale-base", 0), shade: "bottom", bottom: [T("Sale solo <em>de la base</em>", "l")] },
  { dur: 2.2, cut: true, bg: clip("noche", 8), shade: "bottom", bottom: [T("También <em>de noche</em>", "l")] },
  { dur: 2.2, cut: true, bg: clip("quinta", 4), shade: "bottom", bottom: [T("En <em>terrenos grandes</em>", "l")] },
  end("¿Cuál va con tu jardín? <em>Escribinos.</em>") ],
  caption: "Videos reales, sin efectos 🎥🌿\n\nEn pendiente, saliendo solo de la base, de noche y en terrenos grandes: así trabajan los robots cortacésped en jardines de verdad.\n\n¿Cuál va con el tuyo? Escribinos por WhatsApp (link en la bio).\n\n#robotcortacesped #jardin #terramow #hookii #verano" },
 "42-navidad": { title: "Navidad: regalale tiempo", music: ["slow-burn", 80], scenes: [
  { dur: 2.6, at: 0.05, bg: glow, align: "center", center: [{ type: "eyebrow", text: "Navidad" }, T("Este año, <em>regalate tiempo.</em>", "xl")] },
  { dur: 3, bg: clip("arboles", 3), shade: "both", top: [T("Menos horas empujando la cortadora, <em>más horas de verano.</em>", "m")] },
  { dur: 3.2, bg: glow, product: "src/assets/products/v1000.png", productTop: 560, top: [T("Corta solo, <em>todos los días.</em>", "l")], bottom: [{ type: "chips", items: ["Sin cables", "Silencioso", "Desde la app"], at: 0.5 }] },
  end("Consultá disponibilidad <em>antes de Navidad.</em>") ],
  caption: "Este año, regalate tiempo 🎄\n\nMenos horas empujando la cortadora y más horas de verano. El robot cortacésped corta solo todos los días, sin cables y en silencio.\n\nConsultá disponibilidad y precio del día por WhatsApp (link en la bio).\n\n#navidad #regalo #robotcortacesped #jardin #fiestas" },
};

// ---------- HISTORIAS (video de 7 s con música) ----------
const st = (title, music, scene) => ({ title, format: "video", music, scenes: [{ dur: 7, ...scene }] });
const historias = {
 "46-encuesta-m2": st("¿Cuántos m² tenés?", ["zulu", 30.4], { bg: glow, top: [{ type: "pill", text: "Respondé esta historia" }, T("¿Cuántos m² de césped <em>tenés?</em>")], center: [{ type: "space", h: 140 }, { type: "chips", items: ["1 · Menos de 600", "2 · De 600 a 1200", "3 · De 1200 a 2000", "4 · Más de 2000"] }], bottom: [{ type: "lead", text: "Mandanos el número y te decimos qué robot va." }] }),
 "47-tip-altura-verano": st("Tip: altura en verano", ["show-up-get-paid", 20], { bg: clip("arboles", 6), shade: "both", top: [{ type: "eyebrow", text: "Tip de verano" }, T("Con calor, <em>subí la altura de corte.</em>")], bottom: [{ type: "lead", text: "El pasto más alto le da sombra al suelo y aguanta mejor la falta de agua." }] }),
 "48-encuesta-fiestas": st("¿Dónde pasás las fiestas?", ["everything", 25], { bg: glow, top: [{ type: "pill", text: "Respondé esta historia" }, T("¿Dónde pasás <em>las fiestas?</em>")], center: [{ type: "space", h: 140 }, { type: "chips", items: ["1 · En casa, con el jardín lleno", "2 · Afuera: la casa queda sola", "3 · Todavía no sé"] }], bottom: [{ type: "lead", text: "Mandanos el número 👇" }] }),
 "49-como-pedir": st("Cómo lo pedís", ["headshot-glazin", 20], { bg: glow, top: [{ type: "eyebrow", text: "Cómo lo pedís" }, T("En tres pasos", "m")], center: [{ type: "space", h: 60 }, { type: "step", n: "1", text: "Escribinos por WhatsApp" }, { type: "space", h: 30 }, { type: "step", n: "2", text: "Te ayudamos a elegir el modelo" }, { type: "space", h: 30 }, { type: "step", n: "3", text: "Te lo enviamos a todo el país" }], bottom: [{ type: "wa" }] }),
 "50-pileta": st("Vos en la pileta", ["slow-burn", 40], { bg: clip("pies-arriba", 1), shade: "both", top: [T("Vos en la pileta. <em>Él en el pasto.</em>")], bottom: [{ type: "lead", text: "Consultá disponibilidad por WhatsApp." }] }),
 "51-encuesta-vacaciones": st("¿Cuándo te vas?", ["zulu", 95], { bg: glow, top: [{ type: "pill", text: "Respondé esta historia" }, T("¿Cuándo te vas <em>de vacaciones?</em>")], center: [{ type: "space", h: 140 }, { type: "chips", items: ["1 · En diciembre", "2 · En enero", "3 · En febrero", "4 · No me voy"] }], bottom: [{ type: "lead", text: "Si te vas, el robot sigue cortando." }] }),
};

// ---------- CARRUSELES ----------
const car = (title, scenes) => ({ title, format: "carousel", size: [1080, 1350], scenes: scenes.map((s) => ({ dur: 3, ...s })) });
const paso = (n, t, title, lead) => ({ bg: glow, center: [{ type: "step", n, text: t }, T(title), { type: "space", h: 50 }, { type: "lead", text: lead }] });
const cta = (title, lead) => ({ bg: glow, align: "center", center: [{ type: "logo" }, T(title, "m"), { type: "space", h: 20 }, { type: "lead", text: lead }, { type: "space", h: 20 }, { type: "wa" }] });
const carruseles = {
 "13-neomow-l-cual": car("¿Neomow L SE, L o L Pro?", [
  { bg: glow, top: [{ type: "pill", text: "Hookii Neomow L" }, T("¿L SE, L o <em>L Pro?</em>")], center: [{ type: "photo", src: "src/assets/products/neomow-l-pro.jpg", height: 560 }], bottom: [{ type: "lead", text: "Te lo explicamos. Deslizá 👉" }] },
  paso("1", "Hasta 800 m²", "Neomow <em>L SE</em>", "Para jardines medianos. Pasa por pasillos desde 65 cm."),
  paso("2", "Hasta 1200 m²", "Neomow <em>L</em>", "Para casas con parque grande. Hasta 20 zonas desde la app."),
  paso("3", "Hasta 2000 m²", "Neomow <em>L Pro</em>", "Para parques y quintas chicas. Hasta 40 zonas."),
  { bg: glow, top: [T("Las tres <em>tienen:</em>")], center: [{ type: "ticks", items: ["LiDAR 3D 360° + visión con IA", "Sin cable perimetral ni antena", "Pendientes de hasta 27°", "Altura de corte automática, de 20 a 80 mm"] }] },
  cta("¿Cuál va con <em>tu jardín?</em>", "Mandanos los m² y te recomendamos una.") ]),
 "14-checklist-vacaciones": car("Antes de irte de vacaciones", [
  { bg: clip("quinta", 2), shade: "both", top: [{ type: "pill", text: "Checklist" }, T("Antes de irte <em>de vacaciones</em>")], bottom: [{ type: "lead", text: "Para que el robot trabaje tranquilo. Deslizá 👉" }] },
  paso("1", "Horarios", "Programá <em>los horarios</em>", "Elegí días y horas desde la app."),
  paso("2", "Césped", "Despejá <em>el césped</em>", "Juguetes, mangueras y ramas: mejor afuera."),
  paso("3", "Cuchillas", "Revisá <em>las cuchillas</em>", "Si están gastadas, cambialas antes de irte."),
  paso("4", "Base", "Mirá <em>la base</em>", "Que tenga espacio libre adelante para entrar y salir."),
  cta("¿Todavía no <em>tenés robot?</em>", "Escribinos y te ayudamos a elegir.") ]),
};

// ---------- escribir guiones y cortar música ----------
for (const [n, r] of Object.entries(reels)) { const { music, caption, ...j } = r; j.audio = `media/musica/${n}.mp3`; W("videos", n, j); pista(music[0], music[1], j.audio, dur(j)); }
for (const [n, h] of Object.entries(historias)) { const { music, ...j } = h; j.audio = `media/musica/${n}.mp3`; W("historias", n, j); pista(music[0], music[1], j.audio, dur(j)); }
for (const [n, c] of Object.entries(carruseles)) W("carruseles", n, c);

// ---------- calendario ----------
const at = (d, hm) => `2026-12-${String(d).padStart(2, "0")}T${hm}:00-03:00`;
const id = (d, k, n) => `2026-12-${String(d).padStart(2, "0")}-${k}-${n}`;
const posts = [];
const reel = (d, n) => { posts.push({ id: id(d, "reel", n), when: at(d, "19:30"), type: "reel", file: `reels/${n}.mp4`, caption: reels[n].caption, auto: true }); posts.push({ id: id(d, "historia-reel", n), when: at(d, "20:30"), type: "story", file: `reels/${n}.mp4`, auto: true }); };
const hist = (d, hm, n) => posts.push({ id: id(d, "historia", n), when: at(d, hm), type: "story", file: `historias/${n}.mp4`, auto: true });
const carr = (d, n, caption) => posts.push({ id: id(d, "carrusel", n), when: at(d, "11:00"), type: "carousel", files: Array.from({ length: carruseles[n].scenes.length }, (_, i) => `carruseles/${n}/${String(i + 1).padStart(2, "0")}.jpg`), caption, auto: true });
reel(1, "37-neomow-l-versiones");
hist(2, "13:00", "46-encuesta-m2");
reel(3, "38-vacaciones-diciembre");
reel(4, "39-calor-diciembre");
hist(5, "11:00", "47-tip-altura-verano");
carr(6, "13-neomow-l-cual", "¿Neomow L SE, L o L Pro? 👉\n\nL SE hasta 800 m², L hasta 1200 m² y L Pro hasta 2000 m². Las tres con LiDAR 3D + IA, sin cable perimetral y pendientes de hasta 27°.\n\nGuardalo 📌 y mandanos los m² por WhatsApp: te recomendamos una y te pasamos el precio del día (link en la bio).\n\n#hookii #neomow #robotcortacesped #jardin #guiadecompra");
hist(7, "10:00", "48-encuesta-fiestas");
reel(8, "40-feriado");
hist(9, "13:00", "49-como-pedir");
reel(10, "41-videos-reales");
reel(11, "42-navidad");
hist(12, "11:00", "50-pileta");
carr(13, "14-checklist-vacaciones", "Antes de irte de vacaciones, checklist del robot 👉\n\nProgramá los horarios, despejá el césped, revisá las cuchillas y mirá que la base tenga espacio libre.\n\nGuardalo 📌 ¿Todavía no tenés robot? Escribinos por WhatsApp y te ayudamos a elegir (link en la bio).\n\n#vacaciones #verano #robotcortacesped #jardin #checklist");
hist(14, "10:00", "51-encuesta-vacaciones");
const cf = "social/calendario.json"; const c = JSON.parse(fs.readFileSync(cf, "utf8"));
c.posts = c.posts.filter((p) => !p.id.startsWith("2026-12-")).concat(posts).sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
fs.writeFileSync(cf, JSON.stringify(c, null, 2) + "\n");
console.log("posts nuevos:", posts.length);
