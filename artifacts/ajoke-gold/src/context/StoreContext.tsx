import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { products as staticProducts } from '@/data/products';
import {
  DEFAULT_STORE_SETTINGS,
  DbProduct,
  StoreProduct,
  StoreSettings,
  isSupabaseConfigured,
  mapDbProduct,
  supabase,
} from '@/lib/supabase';

interface StoreContextType {
  products: StoreProduct[];
  inStockProducts: StoreProduct[];
  settings: StoreSettings;
  isLoading: boolean;
  isUsingFallback: boolean;
  gramsToAED: (weightInGrams: number) => number;
  refreshStore: () => Promise<void>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const FALLBACK_PRODUCTS: StoreProduct[] = staticProducts.map((p, idx) => ({
  ...p,
  inStock: true,
  featured: idx < 3,
}));

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<StoreProduct[]>(FALLBACK_PRODUCTS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [isUsingFallback, setIsUsingFallback] = useState<boolean>(!isSupabaseConfigured);

  const refreshStore = useCallback(async () => {
    if (!supabase) {
      setIsUsingFallback(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [productsRes, settingsRes] = await Promise.all([
        supabase
          .from('products')
          .select('*')
          .order('featured', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      if (!productsRes.error && productsRes.data && productsRes.data.length > 0) {
        setProducts((productsRes.data as DbProduct[]).map(mapDbProduct));
        setIsUsingFallback(false);
      } else {
        setProducts(FALLBACK_PRODUCTS);
        setIsUsingFallback(true);
      }

      if (!settingsRes.error && settingsRes.data) {
        const s = settingsRes.data as StoreSettings;
        setSettings({
          ...DEFAULT_STORE_SETTINGS,
          ...s,
          gold_price_per_gram_ngn: Number(s.gold_price_per_gram_ngn),
          karat: Number(s.karat),
          markup_percent: Number(s.markup_percent),
          rate_usd_per_aed: Number(s.rate_usd_per_aed),
          rate_ngn_per_aed: Number(s.rate_ngn_per_aed),
        });
      }
    } catch (err) {
      console.error('Failed to load store data from Supabase, using fallback:', err);
      setIsUsingFallback(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStore();
  }, [refreshStore]);

  const inStockProducts = useMemo(
    () => products.filter((p) => p.inStock),
    [products]
  );

  const gramsToAED = useCallback(
    (weightInGrams: number): number => {
      const rate = settings.rate_ngn_per_aed || DEFAULT_STORE_SETTINGS.rate_ngn_per_aed;
      const ngnPerGram = settings.gold_price_per_gram_ngn || DEFAULT_STORE_SETTINGS.gold_price_per_gram_ngn;
      return (weightInGrams * ngnPerGram) / rate;
    },
    [settings.gold_price_per_gram_ngn, settings.rate_ngn_per_aed]
  );

  return (
    <StoreContext.Provider
      value={{
        products,
        inStockProducts,
        settings,
        isLoading,
        isUsingFallback,
        gramsToAED,
        refreshStore,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return ctx;
};
