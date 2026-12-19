import { describe, expect, it } from "vitest";
import { canSeeCash, cashSummary, commissionAmount, parseEntryForm, parseSettleForm, saleState, sharesTotal, toUsd } from "@/lib/cash/core";

describe("equivalente en dólares", () => {
  it("un monto en dólares queda igual", () => {
    expect(toUsd(50, "USD", null)).toBe(50);
  });
  it("un monto en pesos se divide por la cotización, con 2 decimales", () => {
    expect(toUsd(100000, "ARS", 1250)).toBe(80);
    expect(toUsd(1000, "ARS", 1300)).toBe(0.77);
  });
  it("en pesos sin cotización válida no se puede calcular", () => {
    expect(toUsd(1000, "ARS", 0)).toBeNull();
    expect(toUsd(1000, "ARS", null)).toBeNull();
  });
});

describe("monto de una venta", () => {
  it("venta completa, porcentaje o monto fijo", () => {
    expect(commissionAmount(2100, "FULL")).toBe(2100);
    expect(commissionAmount(2100, "PCT", 10)).toBe(210);
    expect(commissionAmount(2100, "FIXED", 150)).toBe(150);
  });
  it("rechaza porcentajes o montos imposibles", () => {
    expect(commissionAmount(2100, "PCT", 120)).toBeNull();
    expect(commissionAmount(2100, "PCT", 0)).toBeNull();
    expect(commissionAmount(2100, "FIXED", -1)).toBeNull();
    expect(commissionAmount(2100, "FIXED")).toBeNull();
  });
});

describe("estado de un pedido en la caja", () => {
  it("cerrado y sin asentar: pendiente", () => {
    expect(saleState({ status: "PAID", cashDismissedAt: null }, false)).toBe("PENDIENTE");
    expect(saleState({ status: "DELIVERED", cashDismissedAt: null }, false)).toBe("PENDIENTE");
  });
  it("asentado: asentada; descartado: descartada", () => {
    expect(saleState({ status: "PAID", cashDismissedAt: null }, true)).toBe("ASENTADA");
    expect(saleState({ status: "PAID", cashDismissedAt: new Date() }, false)).toBe("DESCARTADA");
  });
  it("asentado y después cancelado: a revisar", () => {
    expect(saleState({ status: "CANCELLED", cashDismissedAt: null }, true)).toBe("REVISAR");
  });
  it("todavía no cerrado: no aplica", () => {
    expect(saleState({ status: "NEW", cashDismissedAt: null }, false)).toBe("NO_APLICA");
    expect(saleState({ status: "CANCELLED", cashDismissedAt: null }, false)).toBe("NO_APLICA");
  });
});

describe("resumen de la caja", () => {
  const partners = [
    { id: "a", name: "Sergio", share: 50 },
    { id: "b", name: "Juan Martín", share: 50 },
  ];
  it("Sergio paga un gasto, Juan Martín cobra una venta: Juan Martín le debe a Sergio", () => {
    const s = cashSummary(
      [
        { type: "GASTO", usd: 100, partnerId: "a" },
        { type: "INGRESO", usd: 300, partnerId: "b" },
      ],
      partners,
    );
    expect(s).toMatchObject({ invested: 100, income: 300, result: 200, cashBox: 0 });
    expect(s.partners).toEqual([
      { id: "a", name: "Sergio", share: 50, put: 100, took: 0, part: 100, position: 200 },
      { id: "b", name: "Juan Martín", share: 50, put: 0, took: 300, part: 100, position: -200 },
    ]);
  });
  it("la caja del negocio: aportes y ventas entran, gastos y retiros salen", () => {
    const s = cashSummary(
      [
        { type: "APORTE", usd: 1000, partnerId: "a" },
        { type: "GASTO", usd: 400, partnerId: null },
        { type: "INGRESO", usd: 500, partnerId: null },
        { type: "RETIRO", usd: 50, partnerId: "b" },
      ],
      partners,
    );
    expect(s).toMatchObject({ invested: 400, income: 500, result: 100, cashBox: 1050 });
    // Lo que el negocio les debe a los socios es lo que hay en la caja
    expect(s.partners.reduce((n, p) => n + p.position, 0)).toBeCloseTo(s.cashBox, 2);
  });
  it("sin movimientos todo da cero", () => {
    expect(cashSummary([], partners)).toMatchObject({ invested: 0, income: 0, result: 0, cashBox: 0 });
  });
});

describe("socios", () => {
  it("suma de porcentajes", () => {
    expect(sharesTotal([{ share: 50 }, { share: 50 }])).toBe(100);
    expect(sharesTotal([{ share: 60 }, { share: 30 }])).toBe(90);
  });
  it("solo un socio activo del equipo ve la caja", () => {
    expect(canSeeCash({ role: "ADMIN", active: true, isPartner: true })).toBe(true);
    expect(canSeeCash({ role: "SELLER", active: true, isPartner: true })).toBe(true);
    expect(canSeeCash({ role: "ADMIN", active: true, isPartner: false })).toBe(false);
    expect(canSeeCash({ role: "ADMIN", active: false, isPartner: true })).toBe(false);
    expect(canSeeCash({ role: "CUSTOMER", active: true, isPartner: true })).toBe(false);
  });
});

describe("formulario de movimiento", () => {
  const base = { fecha: "2026-12-19", tipo: "GASTO", concepto: "Meta Ads diciembre", categoria: "Publicidad", monto: "150000", moneda: "ARS", cotizacion: "1250", quien: "a", nota: "" };
  it("acepta un gasto en pesos con cotización", () => {
    expect(parseEntryForm(base)).toEqual({ ok: true, data: { date: "2026-12-19", type: "GASTO", concept: "Meta Ads diciembre", category: "Publicidad", amount: 150000, currency: "ARS", rate: 1250, usd: 120, partnerId: "a", note: null } });
  });
  it("un movimiento de la caja del negocio no tiene socio", () => {
    const r = parseEntryForm({ ...base, quien: "CAJA" });
    expect(r.ok && r.data.partnerId).toBeNull();
  });
  it("en dólares no necesita cotización", () => {
    const r = parseEntryForm({ ...base, moneda: "USD", monto: "80", cotizacion: "" });
    expect(r.ok && r.data).toMatchObject({ currency: "USD", rate: null, usd: 80 });
  });
  it("rechaza pesos sin cotización, montos en cero y gastos sin categoría válida", () => {
    expect(parseEntryForm({ ...base, cotizacion: "" }).ok).toBe(false);
    expect(parseEntryForm({ ...base, monto: "0" }).ok).toBe(false);
    expect(parseEntryForm({ ...base, categoria: "Cualquiera" }).ok).toBe(false);
  });
  it("aportes y retiros tienen que ser de un socio", () => {
    expect(parseEntryForm({ ...base, tipo: "APORTE", categoria: "", quien: "CAJA" }).ok).toBe(false);
    expect(parseEntryForm({ ...base, tipo: "APORTE", categoria: "", quien: "a" }).ok).toBe(true);
  });
});

describe("formulario para asentar una venta", () => {
  it("venta completa, comisión en porcentaje o monto fijo", () => {
    expect(parseSettleForm({ orderId: "o1", modo: "FULL", valor: "", quien: "CAJA", fecha: "2026-12-19" })).toEqual({ ok: true, data: { orderId: "o1", mode: "FULL", value: null, partnerId: null, date: "2026-12-19" } });
    expect(parseSettleForm({ orderId: "o1", modo: "PCT", valor: "10", quien: "b", fecha: "2026-12-19" })).toMatchObject({ ok: true, data: { mode: "PCT", value: 10, partnerId: "b" } });
    expect(parseSettleForm({ orderId: "o1", modo: "PCT", valor: "", quien: "b", fecha: "2026-12-19" }).ok).toBe(false);
  });
});
