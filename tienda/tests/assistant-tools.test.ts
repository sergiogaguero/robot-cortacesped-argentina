import { describe, expect, it } from "vitest";
import { TOOLS, apiTools, parseToolCall, toolsFor } from "@/lib/assistant/tools-core";

const APROBADAS = [
  "agendar_seguimiento",
  "agregar_nota",
  "agregar_nota_pedido",
  "asignar_lead",
  "asignar_pedido",
  "ayuda_app",
  "borrar_lead",
  "buscar_clientes",
  "buscar_conversaciones",
  "buscar_leads",
  "buscar_pedidos",
  "buscar_productos",
  "cambiar_estado_lead",
  "cambiar_estado_pedido",
  "comentarios_pendientes",
  "crear_cliente",
  "crear_lead",
  "crear_pedido",
  "crear_producto",
  "editar_producto",
  "listar_vendedores",
  "marcar_comentario_atendido",
  "pendientes_hoy",
  "responder_comentarios",
  "responder_mensaje",
  "ventas_del_mes",
  "ver_conversacion",
  "ver_lead",
  "ver_pedido",
];
const on = { allowActions: true };

describe("herramientas del asistente", () => {
  it("la lista es exactamente la aprobada", () => {
    expect(TOOLS.map((t) => t.name).sort()).toEqual(APROBADAS);
  });
  it("ninguna herramienta toca configuración, usuarios, claves ni auditoría", () => {
    for (const t of TOOLS) expect(`${t.name} ${t.description}`).not.toMatch(/config|token|clave|contraseña|password|integraci|auditor|usuario|\brol(es)?\b/i);
  });
  it("el vendedor no recibe las de administrador", () => {
    expect(toolsFor("SELLER", on).map((t) => t.name)).not.toContain("ventas_del_mes");
    expect(toolsFor("ADMIN", on).map((t) => t.name)).toContain("ventas_del_mes");
  });
  it("borrar un lead es solo para administradores", () => {
    expect(toolsFor("SELLER", on).map((t) => t.name)).not.toContain("borrar_lead");
    expect(toolsFor("ADMIN", on).map((t) => t.name)).toContain("borrar_lead");
    expect(parseToolCall("borrar_lead", { leadId: "l1" }, "SELLER", on)).toEqual({ ok: false, error: "No tenés permiso para eso." });
    expect(parseToolCall("borrar_lead", { leadId: "l1" }, "ADMIN", on).ok).toBe(true);
    expect(parseToolCall("borrar_lead", { leadId: "l1" }, "ADMIN", { allowActions: false }).ok).toBe(false);
  });
  it("puede proponer altas de leads y clientes, también a un vendedor", () => {
    expect(toolsFor("SELLER", on).map((t) => t.name)).toEqual(expect.arrayContaining(["crear_lead", "crear_cliente"]));
    expect(parseToolCall("crear_cliente", { nombre: "Martin Fulano", telefono: "2498372727", provincia: "Buenos Aires", ciudad: "Tandil", codigoPostal: "7000" }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("crear_cliente", { telefono: "2498372727" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_lead", { nombre: "Ana", origen: "WHATSAPP", asignarme: true }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("crear_lead", { nombre: "Ana", origen: "OTRO" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_lead", { nombre: "Ana" }, "SELLER", { allowActions: false }).ok).toBe(false);
  });
  it("puede proponer un pedido con hasta 5 productos", () => {
    const base = { nombre: "Ana Pérez", telefono: "2494000000", productos: [{ productoId: "p1", cantidad: 2 }], entrega: "PICKUP", medioDePago: "TRANSFER" };
    expect(parseToolCall("crear_pedido", base, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("crear_pedido", { ...base, productos: [{ productoId: "p1", varianteId: "v1", cantidad: 1 }] }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("crear_pedido", { ...base, productos: [] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, productos: [{ productoId: "p1", cantidad: 0 }] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, productos: [{ productoId: "p1", cantidad: 21 }] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, productos: Array.from({ length: 6 }, () => ({ productoId: "p1", cantidad: 1 })) }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, medioDePago: "MERCADOPAGO" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, productos: [{ productoId: "p1", cantidad: 1, precio: 1 }] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, descuento: 500 }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_pedido", { ...base, telefono: undefined }, "SELLER", on).ok).toBe(false);
  });
  it("puede proponer altas y cambios de productos, y cambios en pedidos", () => {
    expect(parseToolCall("crear_producto", { nombre: "Hookii L SE", marca: "Hookii", precio: 1600 }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("crear_producto", { nombre: "Hookii L SE" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("crear_producto", { nombre: "X", marca: "Y", precio: -1 }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("editar_producto", { productoId: "p1", precio: 1990, stock: 3, estado: "ACTIVE" }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("editar_producto", { productoId: "p1", precioAnterior: null }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("editar_producto", { productoId: "p1", variantes: [{ varianteId: "v1", precio: 10 }] }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("editar_producto", { productoId: "p1", slug: "otro" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("cambiar_estado_pedido", { pedidoId: "o1", estado: "SHIPPED", nota: "Despachado por Andreani" }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("cambiar_estado_pedido", { pedidoId: "o1", estado: "BORRADO" }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("asignar_pedido", { pedidoId: "o1", vendedorId: null }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("agregar_nota_pedido", { pedidoId: "o1", texto: "Llamé", tipo: "CALL" }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("editar_producto", { productoId: "p1", precio: 1 }, "SELLER", { allowActions: false }).ok).toBe(false);
  });
  it("puede proponer respuestas a comentarios (de a varios) y a mensajes directos", () => {
    const una = { comentarioId: "k1", texto: "¡Hola! Te lo envío por privado 🙌", modo: "PRIVADO" };
    expect(parseToolCall("responder_comentarios", { respuestas: [una, { ...una, comentarioId: "k2", modo: "PUBLICO" }] }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("responder_comentarios", { respuestas: [] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("responder_comentarios", { respuestas: Array.from({ length: 21 }, (_, i) => ({ ...una, comentarioId: `k${i}` })) }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("responder_comentarios", { respuestas: [{ ...una, modo: "OTRO" }] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("responder_comentarios", { respuestas: [{ ...una, texto: "" }] }, "SELLER", on).ok).toBe(false);
    expect(parseToolCall("responder_mensaje", { conversacionId: "c1", texto: "Hola, ¿cuántos m² tenés?" }, "SELLER", on).ok).toBe(true);
    expect(parseToolCall("responder_mensaje", { conversacionId: "c1", texto: "x" }, "SELLER", { allowActions: false }).ok).toBe(false);
  });
  it("busca comentarios por texto y fecha, incluso los ya atendidos", () => {
    expect(parseToolCall("comentarios_pendientes", { texto: "precio", desde: "2026-12-15", incluirAtendidos: true }, "SELLER", on).ok).toBe(true);
  });
  it("con acciones apagadas solo quedan las de consulta", () => {
    const tools = toolsFor("ADMIN", { allowActions: false });
    expect(tools.length).toBeGreaterThan(0);
    expect(tools.every((t) => t.kind === "read")).toBe(true);
  });
  it("rechaza en el servidor una herramienta de administrador pedida por un vendedor", () => {
    expect(parseToolCall("ventas_del_mes", {}, "SELLER", on)).toEqual({ ok: false, error: "No tenés permiso para eso." });
  });
  it("rechaza una acción cuando las acciones están apagadas", () => {
    expect(parseToolCall("agregar_nota", { leadId: "a", texto: "x" }, "ADMIN", { allowActions: false }).ok).toBe(false);
  });
  it("rechaza una herramienta que no existe", () => {
    expect(parseToolCall("leer_configuracion", {}, "ADMIN", on)).toEqual({ ok: false, error: "Esa herramienta no existe." });
  });
  it("rechaza parámetros de más o inválidos", () => {
    expect(parseToolCall("ver_lead", { leadId: "a", extra: 1 }, "ADMIN", on).ok).toBe(false);
    expect(parseToolCall("agendar_seguimiento", { entidad: "lead", id: "a", fecha: "mañana" }, "ADMIN", on).ok).toBe(false);
    expect(parseToolCall("cambiar_estado_lead", { leadId: "a", estado: "BORRADO" }, "ADMIN", on).ok).toBe(false);
  });
  it("acepta una llamada válida", () => {
    const r = parseToolCall("agendar_seguimiento", { entidad: "lead", id: "abc", fecha: "2026-12-10", nota: "Llamar" }, "SELLER", on);
    expect(r.ok && r.input).toEqual({ entidad: "lead", id: "abc", fecha: "2026-12-10", nota: "Llamar" });
  });
  it("arma el formato que pide la API", () => {
    const [t] = apiTools(TOOLS.filter((x) => x.name === "ver_lead"));
    expect(t).toMatchObject({ name: "ver_lead", input_schema: { type: "object", required: ["leadId"], additionalProperties: false } });
  });
  it("el esquema que ve la IA declara los mismos campos que valida el servidor", () => {
    for (const t of TOOLS) {
      const props = Object.keys((t.inputSchema.properties ?? {}) as Record<string, unknown>).sort();
      const shape = Object.keys((t.input as unknown as { shape: Record<string, unknown> }).shape).sort();
      expect(props, t.name).toEqual(shape);
    }
  });
});
