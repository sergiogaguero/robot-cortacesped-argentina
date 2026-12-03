"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Carrito del navegador (localStorage). Solo guarda qué y cuánto: los precios SIEMPRE se
 * recalculan en el servidor (ver src/lib/store/cart-actions.ts). Los datos de nombre e imagen
 * son una "foto" para mostrar algo mientras se valida.
 */

export type CartItem = {
  productId: string;
  variantId: string | null;
  quantity: number;
  name: string;
  variantName: string | null;
  image: string | null;
  slug: string;
};

type CartState = { items: CartItem[]; couponCode: string | null };

type CartContextValue = CartState & {
  /** false hasta leer localStorage (evita mostrar "carrito vacío" de más) */
  ready: boolean;
  count: number;
  add: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  setCoupon: (code: string | null) => void;
};

const STORAGE_KEY = "rc_cart_v1";
export const MAX_LINE_QTY = 20;

export const cartKey = (i: { productId: string; variantId: string | null }) => `${i.productId}:${i.variantId ?? ""}`;

const CartContext = createContext<CartContextValue | null>(null);

function read(): CartState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { items: [], couponCode: null };
    const data = JSON.parse(raw) as Partial<CartState>;
    const items = Array.isArray(data.items)
      ? data.items
          .filter((i): i is CartItem => !!i && typeof i.productId === "string" && typeof i.quantity === "number")
          .map((i) => ({ ...i, variantId: i.variantId ?? null, quantity: Math.min(MAX_LINE_QTY, Math.max(1, Math.floor(i.quantity))) }))
          .slice(0, 30)
      : [];
    return { items, couponCode: typeof data.couponCode === "string" ? data.couponCode : null };
  } catch {
    return { items: [], couponCode: null };
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CartState>({ items: [], couponCode: null });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(read());
    setReady(true);
    // Sincroniza entre pestañas
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setState(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((fn: (s: CartState) => CartState) => {
    setState((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      ...state,
      ready,
      count: state.items.reduce((n, i) => n + i.quantity, 0),
      add: (item, quantity = 1) =>
        update((s) => {
          const key = cartKey(item);
          const existing = s.items.find((i) => cartKey(i) === key);
          const items = existing
            ? s.items.map((i) => (cartKey(i) === key ? { ...i, ...item, quantity: Math.min(MAX_LINE_QTY, i.quantity + quantity) } : i))
            : [...s.items, { ...item, quantity: Math.min(MAX_LINE_QTY, Math.max(1, quantity)) }];
          return { ...s, items };
        }),
      setQuantity: (key, quantity) =>
        update((s) => ({
          ...s,
          items: s.items.map((i) => (cartKey(i) === key ? { ...i, quantity: Math.min(MAX_LINE_QTY, Math.max(1, Math.floor(quantity) || 1)) } : i)),
        })),
      remove: (key) => update((s) => ({ ...s, items: s.items.filter((i) => cartKey(i) !== key) })),
      clear: () => update(() => ({ items: [], couponCode: null })),
      setCoupon: (code) => update((s) => ({ ...s, couponCode: code ? code.trim().toUpperCase() : null })),
    }),
    [state, ready, update],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}

/** Ícono del carrito con la cantidad (para el header). */
export function CartCount({ className }: { className?: string }) {
  const { count, ready } = useCart();
  if (!ready || count === 0) return null;
  return (
    <span className={className} aria-label={`${count} productos en el carrito`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}
