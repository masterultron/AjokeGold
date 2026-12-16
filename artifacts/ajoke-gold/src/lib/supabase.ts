import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Product } from '@/data/products';

export const PRODUCT_CATEGORIES = [
  'Necklaces',
  'Rings',
  'Earrings & Pendants',
  'Bracelets',
  'Sets',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface StoreProduct extends Product {
  inStock: boolean;
  featured: boolean;
}

export interface DbProduct {
  id: string;
  name: string;
  description: string;
  category: ProductCategory;
  image_url: string;
  weight_in_grams: number;
  in_stock: boolean;
  featured: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StoreSettings {
  id: number;
  gold_price_per_gram_ngn: number;
  auto_sync_gold: boolean;
  karat: number;
  markup_percent: number;
  rate_usd_per_aed: number;
  rate_ngn_per_aed: number;
  last_gold_sync_at: string | null;
  pickup_name: string;
  pickup_line1: string;
  pickup_line2: string;
  pickup_area: string;
  pickup_city: string;
  store_owner_email: string;
  whatsapp_number: string;
  updated_at?: string;
}

export interface OrderItem {
  id?: string;
  name: string;
  quantity: number;
  weightInGrams?: number;
  price: string;
  unitAmountAED?: number;
}

export interface OrderRecord {
  id: string;
  reference: string;
  payment_provider: 'stripe' | 'paypal';
  payment_status: 'pending' | 'paid' | 'failed' | 'cancelled';
  fulfillment_status: 'unfulfilled' | 'ready' | 'fulfilled' | 'cancelled';
  fulfillment_method: 'pickup' | 'delivery';
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string;
  delivery_address: string | null;
  currency: 'AED' | 'USD' | 'NGN';
  amount_aed: number;
  amount_charged: number;
  charged_currency: string;
  items: OrderItem[];
  provider_session_id: string | null;
  email_sent: boolean;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 1,
  gold_price_per_gram_ngn: 180000,
  auto_sync_gold: true,
  karat: 18,
  markup_percent: 15,
  rate_usd_per_aed: 0.272294,
  rate_ngn_per_aed: 365.5,
  last_gold_sync_at: null,
  pickup_name: 'Abdul Bari',
  pickup_line1: '5 Building, 92, 24 Street, 146',
  pickup_line2: 'Omar Bin Al Khattab Road',
  pickup_area: 'Al Murar, Deira',
  pickup_city: 'Dubai Municipality',
  store_owner_email: 'ajbeautystore756@gmail.com',
  whatsapp_number: '',
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export function mapDbProduct(row: DbProduct): StoreProduct {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    category: row.category,
    image: row.image_url,
    weightInGrams: Number(row.weight_in_grams),
    inStock: Boolean(row.in_stock),
    featured: Boolean(row.featured),
  };
}
