import { describe, expect, it } from "vitest";
import { actionSummary, bulkReplyResult, canResolve, commentReplyLine, redirectTarget, toFormEntries } from "@/lib/assistant/actions-core";

const now = new Date("2026-12-08T15:00:00Z");
const pend = { userId: "u1", status: "PENDING", createdAt: new Date("2026-12-08T14:00:00Z") };

describe("propuestas del asistente", () => {
  it("la puede resolver quien la pidió", () => {
    expect(canResolve(pend, "u1", now)).toEqual({ ok: true });
  });
  it("otro usuario no puede confirmarla", () => {
    expect(canResolve(pend, "u2", now)).toEqual({ ok: false, error: "Esa propuesta no es tuya." });
  });
  it.each(["CONFIRMED", "CANCELLED", "FAILED"])("no se resuelve dos veces (%s)", (status) => {
    expect(canResolve({ ...pend, status }, "u1", now)).toEqual({ ok: false, error: "Esa propuesta ya fue resuelta." });
  });
  it("vence a las 24 horas", () => {
    expect(canResolve({ ...pend, createdAt: new Date("2026-12-07T14:59:00Z") }, "u1", now)).toEqual({ ok: false, error: "Esa propuesta venció. Pedila de nuevo." });
  });
  it("resume cada acción en palabras", () => {
    expect(actionSummary("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: "Llamar" }, { target: "Ana Pérez" })).toBe("Agendar seguimiento de Ana Pérez para el 10/12/2026 — Llamar");
    expect(actionSummary("agendar_seguimiento", { entidad: "pedido", id: "o1", fecha: "2026-12-10" }, { target: "el pedido RC-00012" })).toBe("Agendar seguimiento de el pedido RC-00012 para el 10/12/2026");
    expect(actionSummary("cambiar_estado_lead", { leadId: "l1", estado: "QUALIFIED" }, { target: "Ana Pérez" })).toBe("Pasar a Ana Pérez a “Calificado”");
    expect(actionSummary("asignar_lead", { leadId: "l1", vendedorId: null }, { target: "Ana Pérez", seller: null })).toBe("Dejar a Ana Pérez sin asignar");
    expect(actionSummary("asignar_lead", { leadId: "l1", vendedorId: "u9" }, { target: "Ana Pérez", seller: "Juan" })).toBe("Asignar a Ana Pérez a Juan");
    expect(actionSummary("agregar_nota", { leadId: "l1", texto: "Pidió precio" }, { target: "Ana Pérez" })).toBe("Agregar nota a Ana Pérez: “Pidió precio”");
    expect(actionSummary("marcar_comentario_atendido", { comentarioId: "c1" }, { target: "comentario de Luis" })).toBe("Marcar como atendido el comentario de Luis");
  });
  it("muestra entero el texto que se va a guardar, para que se confirme sabiendo qué es", () => {
    const largo = `${"x".repeat(500)} FIN`;
    expect(actionSummary("agregar_nota", { leadId: "l1", texto: largo }, { target: "Ana" })).toContain(largo);
    expect(actionSummary("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: largo.slice(0, 300) }, { target: "Ana" })).toContain(largo.slice(0, 300));
  });
  it("el borrado avisa que no se puede deshacer y usa el borrado del panel", () => {
    expect(actionSummary("borrar_lead", { leadId: "l1" }, { target: "Ana Pérez" })).toBe("Borrar el lead de Ana Pérez con todo su historial. No se puede deshacer.");
    expect(toFormEntries("borrar_lead", { leadId: "l1" })).toEqual({ ids: "l1", op: "delete", confirmDelete: "on" });
  });
  it("el alta de cliente muestra todos los datos que se van a guardar", () => {
    const p = { nombre: "Martin Fulano", telefono: "2498372727", provincia: "Buenos Aires", ciudad: "Tandil", codigoPostal: "7000" };
    expect(actionSummary("crear_cliente", p, { target: "Martin Fulano" })).toBe("Dar de alta al cliente Martin Fulano · tel. 2498372727 · Tandil, Buenos Aires · CP 7000");
    expect(toFormEntries("crear_cliente", p)).toEqual({ name: "Martin Fulano", email: "", phone: "2498372727", province: "Buenos Aires", city: "Tandil", address: "", zip: "7000", docNumber: "", notes: "", source: "asistente" });
  });
  it("el alta de lead muestra los datos y usa el alta del panel", () => {
    const p = { nombre: "Ana Pérez", telefono: "2494000000", interes: "TerraMow V600", asignarme: true };
    expect(actionSummary("crear_lead", p, { target: "Ana Pérez" })).toBe("Cargar un lead nuevo: Ana Pérez · tel. 2494000000 · interés: TerraMow V600 · asignado a vos");
    expect(toFormEntries("crear_lead", p)).toEqual({ source: "MANUAL", name: "Ana Pérez", email: "", phone: "2494000000", productInterest: "TerraMow V600", message: "", assignToMe: "on" });
    expect(toFormEntries("crear_lead", { email: "a@a.com", origen: "WHATSAPP" })).toMatchObject({ source: "WHATSAPP", name: "", email: "a@a.com", assignToMe: "" });
  });
  it("reconoce cuando el panel redirige a la ficha recién creada", () => {
    expect(redirectTarget({ digest: "NEXT_REDIRECT;push;/panel/clientes/abc123;307;" })).toBe("/panel/clientes/abc123");
    expect(redirectTarget({ digest: "NEXT_REDIRECT;replace;/panel/leads/l1;307;" })).toBe("/panel/leads/l1");
  });
  it("reconoce el alta de un producto aunque la ficha traiga parámetros", () => {
    expect(redirectTarget({ digest: "NEXT_REDIRECT;push;/panel/productos/p1?creado=1;307;" })).toBe("/panel/productos/p1?creado=1");
  });
  it("los cambios de pedido usan los campos del panel", () => {
    expect(toFormEntries("cambiar_estado_pedido", { pedidoId: "o1", estado: "SHIPPED", nota: "Andreani" })).toEqual({ orderId: "o1", status: "SHIPPED", note: "Andreani" });
    expect(toFormEntries("asignar_pedido", { pedidoId: "o1", vendedorId: null })).toEqual({ orderId: "o1", assignedToId: "" });
    expect(toFormEntries("agregar_nota_pedido", { pedidoId: "o1", texto: "Llamé" })).toEqual({ orderId: "o1", type: "NOTE", message: "Llamé" });
    expect(actionSummary("cambiar_estado_pedido", { pedidoId: "o1", estado: "SHIPPED", nota: "Andreani" }, { target: "el pedido RC-00012 de Ana" })).toBe("Pasar el pedido RC-00012 de Ana a “Enviado” — Andreani");
    expect(actionSummary("asignar_pedido", { pedidoId: "o1", vendedorId: "u1" }, { target: "el pedido RC-00012 de Ana", seller: "Juan" })).toBe("Asignar el pedido RC-00012 de Ana a Juan");
    expect(actionSummary("agregar_nota_pedido", { pedidoId: "o1", texto: "Llamé", tipo: "CALL" }, { target: "el pedido RC-00012 de Ana" })).toBe("Registrar llamada en el pedido RC-00012 de Ana: “Llamé”");
  });
  it("los productos muestran el detalle armado con el catálogo", () => {
    expect(actionSummary("editar_producto", { productoId: "p1" }, { target: "TerraMow V1000", detail: "Precio: USD 2.100 → USD 1.990" })).toBe("Editar el producto TerraMow V1000\nPrecio: USD 2.100 → USD 1.990");
    expect(actionSummary("crear_producto", { nombre: "X" }, { target: "X", detail: "Nombre: X" })).toBe("Dar de alta el producto X\nNombre: X");
  });
  it("cada respuesta a un comentario muestra a quién, qué comentó y el texto exacto que se va a enviar", () => {
    expect(commentReplyLine({ autor: "Ana", red: "Instagram", comentario: "Precio?", modo: "PRIVADO", texto: "Te lo envío por privado 🙌" })).toBe("- Ana (Instagram) — “Precio?” → por privado: “Te lo envío por privado 🙌”");
    expect(commentReplyLine({ autor: "Luis", red: "Facebook", comentario: "x".repeat(100), modo: "PUBLICO", texto: "¡Gracias!" })).toBe(`- Luis (Facebook) — “${"x".repeat(60)}…” → en público: “¡Gracias!”`);
  });
  it("el resumen de respuestas a comentarios y a un mensaje", () => {
    expect(actionSummary("responder_comentarios", { respuestas: [{}, {}] }, { target: "", detail: "- a\n- b" })).toBe("Responder 2 comentarios\n- a\n- b");
    expect(actionSummary("responder_comentarios", { respuestas: [{}] }, { target: "", detail: "- a" })).toBe("Responder 1 comentario\n- a");
    expect(actionSummary("responder_mensaje", { conversacionId: "c1", texto: "Hola, ¿cuántos m² tenés?" }, { target: "Ana (Instagram)" })).toBe("Enviar a Ana (Instagram) por mensaje directo: “Hola, ¿cuántos m² tenés?”");
    expect(toFormEntries("responder_mensaje", { conversacionId: "c1", texto: "Hola" })).toEqual({ conversationId: "c1", text: "Hola" });
  });
  it("informa cuántas respuestas salieron y cuáles no", () => {
    expect(bulkReplyResult([{ autor: "Ana", ok: true }, { autor: "Luis", ok: true }])).toEqual({ ok: true, message: "Enviadas 2 de 2." });
    expect(bulkReplyResult([{ autor: "Ana", ok: true }, { autor: "Luis", ok: false, error: "Meta rechazó el mensaje" }])).toEqual({ ok: true, message: "Enviadas 1 de 2. No salió: Luis (Meta rechazó el mensaje)." });
    expect(bulkReplyResult([{ autor: "Luis", ok: false, error: "x" }])).toEqual({ error: "No salió ninguna. Luis (x)." });
  });
  it("no toma como alta un error común ni una redirección fuera del panel", () => {
    expect(redirectTarget(new Error("db"))).toBeNull();
    expect(redirectTarget({ digest: "NEXT_REDIRECT;push;/ingresar;307;" })).toBeNull();
    expect(redirectTarget({ digest: "NEXT_REDIRECT;push;https://malo.com/panel/x;307;" })).toBeNull();
    expect(redirectTarget(null)).toBeNull();
  });
  it("el pedido muestra comprador, productos con precio, entrega y pago antes de confirmar", () => {
    const p = { nombre: "Ana Pérez", telefono: "2494000000", productos: [{ productoId: "p1", varianteId: "v1", cantidad: 2 }, { productoId: "p2", cantidad: 1 }], entrega: "DELIVERY", direccion: "Calle 1", ciudad: "Tandil", provincia: "Buenos Aires", codigoPostal: "7000", medioDePago: "TRANSFER", notas: "Entregar el viernes" };
    const detail = "- 2 × TerraMow V1000 — USD 2.100 c/u\nTotal de productos: USD 4.200 (el envío y los cupones se calculan al crear el pedido)";
    expect(actionSummary("crear_pedido", p, { target: "Ana Pérez", detail })).toBe(
      `Crear un pedido para Ana Pérez · tel. 2494000000\n${detail}\nEntrega: Envío a domicilio — Calle 1, Tandil, Buenos Aires (CP 7000)\nPago: Transferencia bancaria\nNotas: Entregar el viernes`,
    );
    expect(toFormEntries("crear_pedido", p)).toEqual({
      leadId: "", name: "Ana Pérez", email: "", phone: "2494000000", shippingMethod: "DELIVERY", province: "Buenos Aires", city: "Tandil", address: "Calle 1", zip: "7000",
      paymentMethod: "TRANSFER", couponCode: "", notes: "Entregar el viernes", item0: "p1:v1", qty0: "2", item1: "p2", qty1: "1",
    });
  });
  it("un pedido con retiro no pide dirección", () => {
    const s = actionSummary("crear_pedido", { nombre: "Ana", telefono: "1", productos: [], entrega: "PICKUP", medioDePago: "CASH", cupon: "VERANO" }, { target: "Ana", detail: "- 1 × X — USD 1 c/u" });
    expect(s).toContain("Entrega: Retiro / entrega a coordinar");
    expect(s).toContain("Pago: Efectivo");
    expect(s).toContain("Cupón: VERANO");
  });
  it("traduce a los campos del panel", () => {
    expect(toFormEntries("agendar_seguimiento", { entidad: "pedido", id: "o1", fecha: "2026-12-10" })).toEqual({ entity: "order", id: "o1", date: "2026-12-10", note: "" });
    expect(toFormEntries("agendar_seguimiento", { entidad: "lead", id: "l1", fecha: "2026-12-10", nota: "Llamar" })).toEqual({ entity: "lead", id: "l1", date: "2026-12-10", note: "Llamar" });
    expect(toFormEntries("cambiar_estado_lead", { leadId: "l1", estado: "WON" })).toEqual({ leadId: "l1", status: "WON" });
    expect(toFormEntries("agregar_nota", { leadId: "l1", texto: "Pidió precio" })).toEqual({ leadId: "l1", type: "NOTE", message: "Pidió precio" });
    expect(toFormEntries("marcar_comentario_atendido", { comentarioId: "c1" })).toEqual({ commentId: "c1", handled: "1" });
    expect(toFormEntries("asignar_lead", { leadId: "l1", vendedorId: null })).toEqual({ leadId: "l1", assignedToId: "" });
    expect(toFormEntries("asignar_lead", { leadId: "l1", vendedorId: "u9" })).toEqual({ leadId: "l1", assignedToId: "u9" });
  });
});
