import { describe, expect, it } from "vitest";
import { avisoMensaje, debeAvisar, endpointValido, enHorario } from "@/lib/push-core";
import { normalizeSettings } from "@/lib/settings-schema";

describe("horario de avisos con sonido (hora de Argentina)", () => {
  it("de 9 a 21", () => {
    expect(enHorario(new Date("2026-12-30T12:00:00Z"), 9, 21)).toBe(true); // 9:00
    expect(enHorario(new Date("2026-12-30T11:59:00Z"), 9, 21)).toBe(false);
    expect(enHorario(new Date("2026-12-30T23:59:00Z"), 9, 21)).toBe(true); // 20:59
    expect(enHorario(new Date("2026-12-31T00:00:00Z"), 9, 21)).toBe(false); // 21:00
  });
  it("de 0 a 24 suena siempre, también a la medianoche", () => {
    expect(enHorario(new Date("2026-12-30T03:00:00Z"), 0, 24)).toBe(true);
  });
  it("un horario que cruza la medianoche", () => {
    expect(enHorario(new Date("2026-12-31T02:00:00Z"), 18, 2)).toBe(true); // 23:00
    expect(enHorario(new Date("2026-12-30T15:00:00Z"), 18, 2)).toBe(false); // 12:00
  });
});

describe("aviso de mensaje nuevo", () => {
  const base = { id: "c1", nombre: "Laura", red: "Messenger", texto: "Hola" };
  it("arma título, texto, link y un solo aviso por charla", () => {
    const a = avisoMensaje({ ...base, texto: "x".repeat(300) });
    expect(a.titulo).toBe("Laura · Messenger");
    expect(a.texto.length).toBeLessThanOrEqual(140);
    expect(a.url).toBe("/panel/redes?c=c1");
    expect(a.tag).toBe("conv-c1");
    expect(a.silencioso).toBe(false);
  });
  it("sin texto dice que hay un mensaje nuevo", () => {
    expect(avisoMensaje({ ...base, texto: null }).texto).toBe("Mensaje nuevo");
    expect(avisoMensaje({ ...base, texto: "  " }).texto).toBe("Mensaje nuevo");
  });
});

describe("dirección del dispositivo", () => {
  it("acepta los servicios de avisos de los navegadores", () => {
    for (const u of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://jmt17.google.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://wns2-by3p.notify.windows.com/w/?token=abc",
    ])
      expect(endpointValido(u), u).toBe(true);
  });
  it("rechaza cualquier otra: el servidor le manda pedidos a esa dirección", () => {
    for (const u of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://evilgoogleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://fcm.googleapis.com:8443/x", "nada", ""])
      expect(endpointValido(u), u).toBe(false);
  });
});

describe("cuándo avisar de un mensaje nuevo", () => {
  const ahora = new Date("2026-12-30T15:00:00Z");
  const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
  it("avisa la primera vez", () => expect(debeAvisar({ ultimoAvisoAt: null, contestadoDesdeUltimoAviso: false }, ahora, 10)).toBe(true));
  it("no repite si avisó hace poco y nadie contestó", () => expect(debeAvisar({ ultimoAvisoAt: hace(3), contestadoDesdeUltimoAviso: false }, ahora, 10)).toBe(false));
  it("avisa si ya habíamos contestado", () => expect(debeAvisar({ ultimoAvisoAt: hace(3), contestadoDesdeUltimoAviso: true }, ahora, 10)).toBe(true));
  it("avisa de nuevo pasado el tiempo", () => expect(debeAvisar({ ultimoAvisoAt: hace(11), contestadoDesdeUltimoAviso: false }, ahora, 10)).toBe(true));
});

describe("configuración de avisos", () => {
  it("una configuración guardada antes de los push conserva lo suyo y toma los valores iniciales", () => {
    const s = normalizeSettings({ notifications: { notifyTeam: false, confirmToCustomer: true, dailyDigest: true } });
    expect(s.notifications.notifyTeam).toBe(false);
    expect(s.notifications.push).toEqual({ newMessage: true, soundFrom: 9, soundTo: 21, minGapMin: 10, attentionAll: true, escalateMin: 15, escalateEmail: true });
  });
});
