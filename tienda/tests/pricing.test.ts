import { describe, expect, it } from "vitest";
import { couponDiscount, orderTotals, priceView, shippingCost, toARS, zoneForProvince, effectiveRate, formatMoney } from "@/lib/pricing";
import { defaultSettings, normalizeSettings } from "@/lib/settings-schema";

const s = (patch: (x: typeof defaultSettings) => void) => {
  const copy = structuredClone(defaultSettings);
  patch(copy);
  return copy;
};

describe("priceView", () => {
  it("por defecto muestra USD y su equivalente en ARS, sin extras", () => {
    const v = priceView(2000, defaultSettings, 1500);
    expect(v.currency).toBe("USD");
    expect(v.ars).toBe(3_000_000);
    expect(v.transfer).toBeNull();
    expect(v.installments).toBeNull();
    expect(v.withoutTaxes).toBeNull();
  });

  it("aplica descuento por transferencia, cuotas y precio sin impuestos si están activos", () => {
    const cfg = s((x) => {
      x.features.transferDiscount = { enabled: true, pct: 10 };
      x.features.installments = { enabled: true, count: 6, surchargePct: 0, label: "sin interés" };
      x.features.taxTransparency = { enabled: true, ivaPct: 21 };
    });
    const v = priceView(1210, cfg, 1000);
    expect(v.transfer?.amount).toBe(1089);
    expect(v.installments?.each).toBeCloseTo(201.67, 2);
    expect(v.installments?.eachArs).toBe(201667);
    expect(v.withoutTaxes?.amount).toBe(1000);
  });

  it("con moneda base ARS no muestra conversión", () => {
    const v = priceView(500000, s((x) => (x.currency.base = "ARS")), 1500);
    expect(v.ars).toBeNull();
  });

  it("compareAt solo si es mayor al precio", () => {
    expect(priceView(100, defaultSettings, 1, 90).compareAt).toBeNull();
    expect(priceView(100, defaultSettings, 1, 120).compareAt).toBe(120);
  });
});

describe("cupones", () => {
  const base = { type: "PERCENT" as const, value: 10, minSubtotal: null, maxUses: null, uses: 0, active: true, startsAt: null, endsAt: null };
  it("porcentaje", () => expect(couponDiscount(base, 2000)).toEqual({ ok: true, discount: 200 }));
  it("fijo no supera el subtotal", () => expect(couponDiscount({ ...base, type: "FIXED", value: 5000 }, 2000)).toEqual({ ok: true, discount: 2000 }));
  it("rechaza vencido, inactivo, agotado y bajo mínimo", () => {
    expect(couponDiscount({ ...base, endsAt: new Date("2020-01-01") }, 100).ok).toBe(false);
    expect(couponDiscount({ ...base, active: false }, 100).ok).toBe(false);
    expect(couponDiscount({ ...base, maxUses: 3, uses: 3 }, 100).ok).toBe(false);
    expect(couponDiscount({ ...base, minSubtotal: 500 }, 100).ok).toBe(false);
  });
});

describe("envíos", () => {
  const zones = [
    { id: "a", name: "AMBA", provinces: ["Buenos Aires"], price: 0, freeFrom: null, eta: null, active: true },
    { id: "b", name: "Resto", provinces: [], price: 40, freeFrom: 3000, eta: null, active: true },
    { id: "c", name: "Inactiva", provinces: ["Mendoza"], price: 1, freeFrom: null, eta: null, active: false },
  ];
  it("elige la zona específica antes que la general", () => {
    expect(zoneForProvince(zones, "Buenos Aires")?.id).toBe("a");
    expect(zoneForProvince(zones, "Mendoza")?.id).toBe("b");
  });
  it("envío gratis desde el mínimo", () => {
    expect(shippingCost(zones[1]!, 2999)).toBe(40);
    expect(shippingCost(zones[1]!, 3000)).toBe(0);
  });
});

describe("totales", () => {
  it("subtotal, cupón, descuento por medio de pago y envío", () => {
    const t = orderTotals({ lines: [{ unitPrice: 1000, quantity: 2 }], discount: 200, shipping: 40, paymentDiscountPct: 10 });
    expect(t).toEqual({ subtotal: 2000, discount: 380, shipping: 40, total: 1660 });
  });
});

describe("moneda", () => {
  it("cotización con recargo y conversión", () => {
    expect(effectiveRate(1000, 5)).toBe(1050);
    expect(toARS(10, "USD", 1050)).toBe(10500);
    expect(toARS(10, "ARS", 1050)).toBe(10);
  });
  it("formatea en es-AR", () => {
    expect(formatMoney(2100, "USD")).toBe("US$ 2.100");
    expect(formatMoney(3286500, "ARS").replace(/\s/g, " ")).toMatch(/\$ ?3\.286\.500/);
  });
});

describe("configuración", () => {
  it("completa defaults y descarta solo la sección inválida", () => {
    const n = normalizeSettings({ store: { name: "X" }, currency: { base: "EUR" } });
    expect(n.store.name).toBe("X");
    expect(n.currency.base).toBe("USD");
    expect(n.features.regretButton.enabled).toBe(false);
  });
});
