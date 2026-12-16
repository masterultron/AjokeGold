import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { Product } from '@/data/products';
import { useStore } from '@/context/StoreContext';

export type Currency = 'AED' | 'USD' | 'NGN';

export interface CartItem {
  product: Product;
  quantity: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (product: Product) => void;
  removeFromCart: (productId: string) => void;
  incrementQuantity: (productId: string) => void;
  decrementQuantity: (productId: string) => void;
  clearCart: () => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  formatPrice: (priceInAED: number) => string;
  gramsToAED: (weightInGrams: number) => number;
  totalItems: number;
  subtotal: number;
  subtotalInNGN: number;
  subtotalInUSD: number;
  subtotalInSelectedCurrency: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'ajoke_gold_cart_v1';

const CURRENCY_SYMBOLS: Record<Currency, string> = {
  AED: 'د.إ',
  USD: '$',
  NGN: '₦',
};

// Static fallback export for any legacy callers outside React context
export const gramsToAED = (weightInGrams: number): number => {
  return (weightInGrams * 180000) / 365.5;
};

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, gramsToAED: dynamicGramsToAED } = useStore();
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [currency, setCurrency] = useState<Currency>('AED');

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const exchangeRates: Record<Currency, number> = useMemo(
    () => ({
      AED: 1,
      USD: settings.rate_usd_per_aed,
      NGN: settings.rate_ngn_per_aed,
    }),
    [settings.rate_usd_per_aed, settings.rate_ngn_per_aed]
  );

  const addToCart = useCallback((product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const incrementQuantity = useCallback((productId: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity: item.quantity + 1 } : item
      )
    );
  }, []);

  const decrementQuantity = useCallback((productId: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.max(1, item.quantity - 1) }
          : item
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const formatPrice = useCallback(
    (priceInAED: number) => {
      const converted = priceInAED * exchangeRates[currency];
      return `${CURRENCY_SYMBOLS[currency]} ${converted.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    },
    [currency, exchangeRates]
  );

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const priceAED = dynamicGramsToAED(item.product.weightInGrams);
        return sum + priceAED * item.quantity;
      }, 0),
    [cart, dynamicGramsToAED]
  );

  const subtotalInNGN = useMemo(() => subtotal * exchangeRates.NGN, [subtotal, exchangeRates.NGN]);
  const subtotalInUSD = useMemo(() => subtotal * exchangeRates.USD, [subtotal, exchangeRates.USD]);
  const subtotalInSelectedCurrency = useMemo(
    () => subtotal * exchangeRates[currency],
    [subtotal, currency, exchangeRates]
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        incrementQuantity,
        decrementQuantity,
        clearCart,
        currency,
        setCurrency,
        formatPrice,
        gramsToAED: dynamicGramsToAED,
        totalItems,
        subtotal,
        subtotalInNGN,
        subtotalInUSD,
        subtotalInSelectedCurrency,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
