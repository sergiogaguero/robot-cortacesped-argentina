"use client";

import { useEffect, useRef, useState } from "react";
import { quoteCart } from "@/lib/store/cart-actions";
import type { Quote, QuoteInput } from "@/lib/store/types";

/** Pide al servidor la cotización del carrito cada vez que cambian los datos (con un pequeño retardo). */
export function useQuote(input: QuoteInput | null, delay = 250) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const key = input ? JSON.stringify(input) : "";

  useEffect(() => {
    if (!key) return;
    const id = ++seq.current;
    setLoading(true);
    const t = setTimeout(() => {
      quoteCart(JSON.parse(key) as QuoteInput)
        .then((q) => {
          if (id !== seq.current) return;
          setQuote(q);
          setError(null);
        })
        .catch(() => id === seq.current && setError("No pudimos actualizar los precios. Revisá tu conexión."))
        .finally(() => id === seq.current && setLoading(false));
    }, delay);
    return () => clearTimeout(t);
  }, [key, delay]);

  return { quote, loading, error };
}
