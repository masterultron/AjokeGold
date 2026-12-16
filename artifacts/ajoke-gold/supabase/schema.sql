-- =============================================================================
-- Ajoke Gold International — Supabase Database Schema, RLS Policies & Storage
-- Paste this entire file into: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- Safe to re-run (idempotent).
-- =============================================================================

-- 1. Helper trigger to keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Products table
create table if not exists public.products (
  id text primary key,
  name text not null,
  description text not null default '',
  category text not null check (
    category in ('Necklaces', 'Rings', 'Earrings & Pendants', 'Bracelets', 'Sets')
  ),
  image_url text not null,
  weight_in_grams numeric(10, 2) not null check (weight_in_grams > 0),
  in_stock boolean not null default true,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create index if not exists idx_products_category on public.products (category);
create index if not exists idx_products_in_stock on public.products (in_stock);

-- 3. Store settings table (singleton row with id = 1)
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  gold_price_per_gram_ngn numeric(14, 2) not null default 180000,
  auto_sync_gold boolean not null default true,
  karat integer not null default 18 check (karat in (18, 21, 22, 24)),
  markup_percent numeric(6, 2) not null default 15,
  rate_usd_per_aed numeric(10, 6) not null default 0.272294,
  rate_ngn_per_aed numeric(12, 4) not null default 365.5,
  last_gold_sync_at timestamptz,
  pickup_name text not null default 'Abdul Bari',
  pickup_line1 text not null default '5 Building, 92, 24 Street, 146',
  pickup_line2 text not null default 'Omar Bin Al Khattab Road',
  pickup_area text not null default 'Al Murar, Deira',
  pickup_city text not null default 'Dubai Municipality',
  store_owner_email text not null default 'ajbeautystore756@gmail.com',
  whatsapp_number text not null default '',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_store_settings_updated_at on public.store_settings;
create trigger trg_store_settings_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

insert into public.store_settings (id)
values (1)
on conflict (id) do nothing;

-- 4. Orders table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  payment_provider text not null check (payment_provider in ('stripe', 'paypal')),
  payment_status text not null default 'pending' check (
    payment_status in ('pending', 'paid', 'failed', 'cancelled')
  ),
  fulfillment_status text not null default 'unfulfilled' check (
    fulfillment_status in ('unfulfilled', 'ready', 'fulfilled', 'cancelled')
  ),
  fulfillment_method text not null check (fulfillment_method in ('pickup', 'delivery')),
  buyer_name text not null,
  buyer_email text not null,
  buyer_phone text not null,
  delivery_address text,
  currency text not null check (currency in ('AED', 'USD', 'NGN')),
  amount_aed numeric(14, 2) not null,
  amount_charged numeric(14, 2) not null,
  charged_currency text not null,
  items jsonb not null default '[]'::jsonb,
  provider_session_id text,
  email_sent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create index if not exists idx_orders_created_at on public.orders (created_at desc);
create index if not exists idx_orders_payment_status on public.orders (payment_status);

-- 5. Row Level Security (RLS)
-- Note: Disable public signups in Supabase Auth -> Providers -> Email (or Auth -> Settings)
-- so only the admin account(s) you create can sign in.
alter table public.products enable row level security;
alter table public.store_settings enable row level security;
alter table public.orders enable row level security;

-- Products policies
drop policy if exists "Public read products" on public.products;
create policy "Public read products"
  on public.products for select
  using (true);

drop policy if exists "Admin manage products" on public.products;
create policy "Admin manage products"
  on public.products for all
  to authenticated
  using (true)
  with check (true);

-- Store settings policies
drop policy if exists "Public read store settings" on public.store_settings;
create policy "Public read store settings"
  on public.store_settings for select
  using (true);

drop policy if exists "Admin manage store settings" on public.store_settings;
create policy "Admin manage store settings"
  on public.store_settings for all
  to authenticated
  using (true)
  with check (true);

-- Orders policies (public cannot read orders; Netlify functions use service_role key)
drop policy if exists "Admin read orders" on public.orders;
create policy "Admin read orders"
  on public.orders for select
  to authenticated
  using (true);

drop policy if exists "Admin update orders" on public.orders;
create policy "Admin update orders"
  on public.orders for update
  to authenticated
  using (true)
  with check (true);

-- 6. Storage bucket for jewelry photos uploaded from /admin
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read product images" on storage.objects;
create policy "Public read product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "Admin upload product images" on storage.objects;
create policy "Admin upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images');

drop policy if exists "Admin update product images" on storage.objects;
create policy "Admin update product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Admin delete product images" on storage.objects;
create policy "Admin delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images');
