import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { MenuItem } from "../types";

export type CartLine = { item: MenuItem; quantity: number };
export type CartState = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  tableCode: string;
  add: (item: MenuItem) => void;
  decrement: (itemId: string) => void;
  setTableCode: (code: string) => void;
  clear: () => void;
};

export const CartContext = createContext<CartState | null>(null);

export function useCart(): CartState {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [tableCode, setTableCode] = useState("");
  const add = useCallback((item: MenuItem) => {
    setLines((current) => {
      const existing = current.find((line) => line.item.id === item.id);
      if (existing) {
        return current.map((line) =>
          line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { item, quantity: 1 }];
    });
  }, []);
  const decrement = useCallback((itemId: string) => {
    setLines((current) =>
      current
        .map((line) =>
          line.item.id === itemId ? { ...line, quantity: line.quantity - 1 } : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }, []);
  const clear = useCallback(() => {
    setLines([]);
    setTableCode("");
  }, []);
  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((total, line) => total + line.quantity, 0),
      subtotal: lines.reduce(
        (total, line) => total + line.item.price * line.quantity,
        0,
      ),
      tableCode,
      add,
      decrement,
      setTableCode,
      clear,
    }),
    [lines, tableCode, add, decrement, setTableCode, clear],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
