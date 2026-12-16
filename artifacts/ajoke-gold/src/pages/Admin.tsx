import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  DEFAULT_STORE_SETTINGS,
  OrderRecord,
  PRODUCT_CATEGORIES,
  ProductCategory,
  StoreProduct,
  StoreSettings,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import { useStore } from '@/context/StoreContext';
import { Button } from '@/components/ui/button';
import {
  Gem,
  Coins,
  ShoppingBag,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Upload,
  RefreshCw,
  Search,
  Check,
  X,
  Phone,
  MessageCircle,
  Loader2,
  Star,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';

type AdminTab = 'jewelry' | 'pricing' | 'orders';

interface ProductFormState {
  id: string;
  name: string;
  description: string;
  category: ProductCategory;
  weightInGrams: string;
  image: string;
  inStock: boolean;
  featured: boolean;
}

const EMPTY_FORM: ProductFormState = {
  id: '',
  name: '',
  description: '',
  category: 'Necklaces',
  weightInGrams: '',
  image: '',
  inStock: true,
  featured: false,
};

function formatWhatsAppUrl(phone: string, buyerName: string, ref: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const msg = encodeURIComponent(
    `Hello ${buyerName}, thank you for your Ajoke Gold International order (${ref}).`
  );
  return `https://wa.me/${digits}?text=${msg}`;
}

export default function Admin() {
  const { products, settings, refreshStore, gramsToAED } = useStore();
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Active tab & feedback banner
  const [activeTab, setActiveTab] = useState<AdminTab>('jewelry');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Jewelry state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [editingProduct, setEditingProduct] = useState<ProductFormState | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Pricing & settings state
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingGold, setSyncingGold] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'all' | 'paid' | 'pending' | 'unfulfilled' | 'fulfilled'>('all');

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const loadOrders = useCallback(async () => {
    if (!supabase || !session) return;
    setOrdersLoading(true);
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      showNotice('error', `Could not load orders: ${error.message}`);
    } else {
      setOrders((data || []) as OrderRecord[]);
    }
    setOrdersLoading(false);
  }, [session, showNotice]);

  useEffect(() => {
    if (session && activeTab === 'orders') {
      loadOrders();
    }
  }, [session, activeTab, loadOrders]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoginError('');
    setLoggingIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoginError(error.message);
    }
    setLoggingIn(false);
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  // --- JEWELRY CRUD ---
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = categoryFilter === 'All' || p.category === categoryFilter;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [products, search, categoryFilter]);

  const openAddProduct = () => {
    setIsNewProduct(true);
    setEditingProduct({
      ...EMPTY_FORM,
      id: `p${Date.now().toString().slice(-6)}`,
    });
  };

  const openEditProduct = (p: StoreProduct) => {
    setIsNewProduct(false);
    setEditingProduct({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      weightInGrams: String(p.weightInGrams),
      image: p.image,
      inStock: p.inStock,
      featured: p.featured,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase || !editingProduct) return;

    setUploadingImage(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const filePath = `${editingProduct.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('product-images')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadErr) {
        showNotice('error', `Photo upload failed: ${uploadErr.message}`);
        return;
      }

      const { data: urlData } = supabase.storage.from('product-images').getPublicUrl(filePath);
      setEditingProduct((prev) => (prev ? { ...prev, image: urlData.publicUrl } : prev));
      showNotice('success', 'Photo uploaded!');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !editingProduct) return;

    const weight = Number(editingProduct.weightInGrams);
    if (!editingProduct.name.trim() || !Number.isFinite(weight) || weight <= 0) {
      showNotice('error', 'Please enter a valid piece name and weight in grams.');
      return;
    }
    if (!editingProduct.image.trim()) {
      showNotice('error', 'Please upload a photo or paste an image URL.');
      return;
    }

    setSavingProduct(true);
    const payload = {
      id: editingProduct.id.trim() || `p${Date.now()}`,
      name: editingProduct.name.trim(),
      description: editingProduct.description.trim(),
      category: editingProduct.category,
      image_url: editingProduct.image.trim(),
      weight_in_grams: weight,
      in_stock: editingProduct.inStock,
      featured: editingProduct.featured,
    };

    const { error } = isNewProduct
      ? await supabase.from('products').insert(payload)
      : await supabase.from('products').update(payload).eq('id', payload.id);

    setSavingProduct(false);

    if (error) {
      showNotice('error', `Save failed: ${error.message}`);
      return;
    }

    setEditingProduct(null);
    await refreshStore();
    showNotice('success', isNewProduct ? 'Jewelry piece added!' : 'Jewelry piece updated!');
  };

  const handleToggleStock = async (p: StoreProduct) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('products')
      .update({ in_stock: !p.inStock })
      .eq('id', p.id);

    if (error) {
      showNotice('error', `Could not update stock: ${error.message}`);
      return;
    }
    await refreshStore();
  };

  const handleDeleteProduct = async (p: StoreProduct) => {
    if (!supabase) return;
    const ok = window.confirm(`Delete "${p.name}"? This cannot be undone.`);
    if (!ok) return;

    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (error) {
      showNotice('error', `Delete failed: ${error.message}`);
      return;
    }
    await refreshStore();
    showNotice('success', `Deleted "${p.name}".`);
  };

  // --- GOLD PRICE & SETTINGS ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSavingSettings(true);

    const { error } = await supabase
      .from('store_settings')
      .upsert({
        id: 1,
        gold_price_per_gram_ngn: Number(settingsForm.gold_price_per_gram_ngn) || DEFAULT_STORE_SETTINGS.gold_price_per_gram_ngn,
        auto_sync_gold: settingsForm.auto_sync_gold,
        karat: Number(settingsForm.karat) || 18,
        markup_percent: Number(settingsForm.markup_percent) || 0,
        rate_usd_per_aed: Number(settingsForm.rate_usd_per_aed) || DEFAULT_STORE_SETTINGS.rate_usd_per_aed,
        rate_ngn_per_aed: Number(settingsForm.rate_ngn_per_aed) || DEFAULT_STORE_SETTINGS.rate_ngn_per_aed,
        pickup_name: settingsForm.pickup_name,
        pickup_line1: settingsForm.pickup_line1,
        pickup_line2: settingsForm.pickup_line2,
        pickup_area: settingsForm.pickup_area,
        pickup_city: settingsForm.pickup_city,
        store_owner_email: settingsForm.store_owner_email,
        whatsapp_number: settingsForm.whatsapp_number,
      });

    setSavingSettings(false);
    if (error) {
      showNotice('error', `Could not save settings: ${error.message}`);
      return;
    }

    await refreshStore();
    showNotice('success', 'Store pricing & settings saved! All product prices are updated.');
  };

  const handleSyncGoldNow = async () => {
    if (!session) return;
    setSyncingGold(true);
    try {
      const res = await fetch('/.netlify/functions/sync-gold-price', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          force: true,
          karat: Number(settingsForm.karat) || 18,
          markup_percent: Number(settingsForm.markup_percent) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice('error', data.error || 'Gold price sync failed.');
      } else {
        await refreshStore();
        showNotice(
          'success',
          `Live gold synced! New price: ₦${Number(data.gold_price_per_gram_ngn).toLocaleString()}/g`
        );
      }
    } catch {
      showNotice('error', 'Could not reach the gold-sync function. Make sure the site is deployed on Netlify.');
    } finally {
      setSyncingGold(false);
    }
  };

  // --- ORDERS ---
  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    if (orderFilter === 'paid' || orderFilter === 'pending') {
      return orders.filter((o) => o.payment_status === orderFilter);
    }
    return orders.filter((o) => o.fulfillment_status === orderFilter);
  }, [orders, orderFilter]);

  const handleOrderFulfillmentChange = async (
    orderId: string,
    nextStatus: OrderRecord['fulfillment_status']
  ) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('orders')
      .update({ fulfillment_status: nextStatus })
      .eq('id', orderId);

    if (error) {
      showNotice('error', `Could not update order: ${error.message}`);
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, fulfillment_status: nextStatus } : o))
    );
    showNotice('success', `Order marked as ${nextStatus}.`);
  };

  // --- RENDER GUARDS ---
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white pt-32 pb-20 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full border border-yellow-500/30 bg-yellow-500/5 p-8 space-y-4">
          <div className="flex items-center gap-3 text-yellow-400">
            <AlertTriangle className="w-6 h-6" />
            <h1 className="font-serif text-2xl text-white">Supabase Not Connected Yet</h1>
          </div>
          <p className="text-white/70 text-sm leading-relaxed">
            Add <code className="text-primary">VITE_SUPABASE_URL</code> and{' '}
            <code className="text-primary">VITE_SUPABASE_ANON_KEY</code> to your{' '}
            <code>.env.local</code> (or Netlify Environment Variables) and run{' '}
            <code>supabase/schema.sql</code> to enable the Admin Dashboard.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white pt-32 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white pt-28 pb-16 px-4 flex items-center justify-center">
        <div className="w-full max-w-md border border-white/10 bg-[#0a0a0a] p-8 md:p-10 relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-primary" />
          <header className="text-center mb-8">
            <h1 className="font-serif text-3xl text-white mb-2">Store Admin</h1>
            <p className="text-white/40 text-[10px] uppercase tracking-[0.25em]">
              Ajoke Gold International
            </p>
          </header>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                Admin Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="owner@ajokegold.com"
                className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
              />
            </div>

            <div>
              <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
              />
            </div>

            {loginError && (
              <p className="text-red-400 text-xs bg-red-500/10 border border-red-500/30 p-3">
                {loginError}
              </p>
            )}

            <Button
              type="submit"
              disabled={loggingIn}
              className="w-full bg-primary text-black hover:bg-primary/90 rounded-none h-12 uppercase tracking-widest text-xs font-bold"
            >
              {loggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign In'}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // Preview price inside Add/Edit modal
  const previewWeight = Number(editingProduct?.weightInGrams || 0);
  const previewAED = previewWeight > 0 ? gramsToAED(previewWeight) : 0;
  const previewNGN = previewAED * settings.rate_ngn_per_aed;
  const previewUSD = previewAED * settings.rate_usd_per_aed;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white pt-28 pb-24 px-4 md:px-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="font-serif text-3xl md:text-4xl text-white">Admin Dashboard</h1>
            <p className="text-white/40 text-xs mt-1">
              Signed in as {session.user.email} • Live rate: ₦
              {settings.gold_price_per_gram_ngn.toLocaleString()}/g ({settings.karat}k)
            </p>
          </div>
          <Button
            variant="outline"
            onClick={handleLogout}
            className="border-white/20 text-white/80 hover:text-white hover:bg-white/10 rounded-none self-start sm:self-auto"
          >
            <LogOut className="w-4 h-4 mr-2" /> Sign Out
          </Button>
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={`p-4 border text-sm flex items-center justify-between ${
              notice.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/40 bg-red-500/10 text-red-200'
            }`}
          >
            <span>{notice.text}</span>
            <button onClick={() => setNotice(null)} className="opacity-60 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <button
            onClick={() => setActiveTab('jewelry')}
            className={`flex items-center justify-center gap-2 py-4 px-3 border text-xs uppercase tracking-widest font-bold transition-all ${
              activeTab === 'jewelry'
                ? 'border-primary bg-primary text-black'
                : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
            }`}
          >
            <Gem className="w-4 h-4" />
            <span>Jewelry ({products.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('pricing')}
            className={`flex items-center justify-center gap-2 py-4 px-3 border text-xs uppercase tracking-widest font-bold transition-all ${
              activeTab === 'pricing'
                ? 'border-primary bg-primary text-black'
                : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Gold Price</span>
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`flex items-center justify-center gap-2 py-4 px-3 border text-xs uppercase tracking-widest font-bold transition-all ${
              activeTab === 'orders'
                ? 'border-primary bg-primary text-black'
                : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Orders</span>
          </button>
        </div>

        {/* ==================== TAB 1: JEWELRY ==================== */}
        {activeTab === 'jewelry' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row gap-3 justify-between">
              <div className="flex flex-col sm:flex-row gap-3 flex-1">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search jewelry name or ID..."
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/30 pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-primary/60"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="bg-[#141414] border border-white/10 text-white px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
                >
                  <option value="All">All Categories ({products.length})</option>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                onClick={openAddProduct}
                className="bg-primary text-black hover:bg-primary/90 rounded-none h-11 px-6 uppercase tracking-widest text-xs font-bold"
              >
                <Plus className="w-4 h-4 mr-2" /> Add Jewelry Piece
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.slice(0, 60).map((p) => {
                const aed = gramsToAED(p.weightInGrams);
                const ngn = aed * settings.rate_ngn_per_aed;
                return (
                  <div
                    key={p.id}
                    className={`border p-4 flex gap-4 bg-white/[0.02] ${
                      p.inStock ? 'border-white/10' : 'border-red-500/30 opacity-70'
                    }`}
                  >
                    <img
                      src={p.image}
                      alt={p.name}
                      loading="lazy"
                      className="w-20 h-24 object-cover border border-white/10 flex-shrink-0 bg-white/5"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif text-base text-white truncate">{p.name}</h3>
                          {p.featured && (
                            <Star className="w-3.5 h-3.5 text-primary fill-primary flex-shrink-0 mt-1" />
                          )}
                        </div>
                        <p className="text-[11px] text-white/40 uppercase tracking-wider">
                          {p.category} • {p.weightInGrams}g
                        </p>
                        <p className="text-primary text-sm font-medium mt-1">
                          ₦{Math.round(ngn).toLocaleString()} / د.إ {aed.toFixed(0)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => handleToggleStock(p)}
                          title={p.inStock ? 'Hide (Out of Stock)' : 'Show (In Stock)'}
                          className={`text-[10px] uppercase tracking-wider px-2 py-1 border flex items-center gap-1 ${
                            p.inStock
                              ? 'border-emerald-500/30 text-emerald-300 bg-emerald-500/10'
                              : 'border-red-500/30 text-red-300 bg-red-500/10'
                          }`}
                        >
                          {p.inStock ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {p.inStock ? 'Live' : 'Hidden'}
                        </button>
                        <button
                          onClick={() => openEditProduct(p)}
                          className="text-white/60 hover:text-primary p-1.5 border border-white/10"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p)}
                          className="text-white/60 hover:text-red-400 p-1.5 border border-white/10"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredProducts.length > 60 && (
              <p className="text-center text-xs text-white/40">
                Showing first 60 of {filteredProducts.length} matching pieces — use search or category filter to narrow down.
              </p>
            )}
          </div>
        )}

        {/* ==================== TAB 2: GOLD PRICE & STORE SETTINGS ==================== */}
        {activeTab === 'pricing' && (
          <form onSubmit={handleSaveSettings} className="space-y-8 max-w-3xl">
            {/* Gold Price Card */}
            <div className="border border-primary/30 bg-primary/5 p-6 md:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-primary text-[10px] uppercase tracking-[0.25em] font-bold">
                    Live Store Gold Rate
                  </p>
                  <p className="font-serif text-3xl md:text-4xl text-white mt-1">
                    ₦{Number(settingsForm.gold_price_per_gram_ngn).toLocaleString()}
                    <span className="text-base text-white/50 font-sans"> / gram</span>
                  </p>
                  {settings.last_gold_sync_at && (
                    <p className="text-white/40 text-xs mt-1">
                      Last auto-sync: {new Date(settings.last_gold_sync_at).toLocaleString()}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  onClick={handleSyncGoldNow}
                  disabled={syncingGold}
                  className="bg-primary text-black hover:bg-primary/90 rounded-none uppercase tracking-widest text-xs font-bold h-11 px-5"
                >
                  {syncingGold ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <RefreshCw className="w-4 h-4 mr-2" />
                  )}
                  Sync Live Price Now
                </Button>
              </div>

              {/* Auto-Sync Toggle */}
              <div className="flex items-center justify-between border-t border-white/10 pt-5 gap-4">
                <div>
                  <p className="text-sm font-medium text-white">Auto-update gold price daily</p>
                  <p className="text-xs text-white/50">
                    When ON, your store pulls the live global gold price + exchange rates every morning and adds your markup automatically. Turn OFF to set your own fixed price per gram.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettingsForm((prev) => ({ ...prev, auto_sync_gold: !prev.auto_sync_gold }))
                  }
                  className={`w-14 h-7 rounded-full transition-colors flex items-center px-1 flex-shrink-0 ${
                    settingsForm.auto_sync_gold ? 'bg-primary justify-end' : 'bg-white/20 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-black block" />
                </button>
              </div>

              {settingsForm.auto_sync_gold ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                      Gold Karat
                    </label>
                    <select
                      value={settingsForm.karat}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({ ...prev, karat: Number(e.target.value) }))
                      }
                      className="w-full bg-[#141414] border border-white/10 text-white px-4 py-3 text-sm"
                    >
                      <option value={18}>18K (75% pure)</option>
                      <option value={21}>21K (87.5% pure)</option>
                      <option value={22}>22K (91.6% pure)</option>
                      <option value={24}>24K (99.9% pure)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                      Retail Markup (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={settingsForm.markup_percent}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          markup_percent: Number(e.target.value),
                        }))
                      }
                      className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Manual Price per Gram (NGN) — updates all {products.length} pieces instantly
                  </label>
                  <input
                    type="number"
                    step="500"
                    min="1000"
                    value={settingsForm.gold_price_per_gram_ngn}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        gold_price_per_gram_ngn: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-base"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-white/10 pt-5">
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Exchange Rate: 1 AED to NGN
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={settingsForm.rate_ngn_per_aed}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        rate_ngn_per_aed: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Exchange Rate: 1 AED to USD
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={settingsForm.rate_usd_per_aed}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        rate_usd_per_aed: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Pickup & Contact Settings */}
            <div className="border border-white/10 p-6 md:p-8 space-y-4">
              <h2 className="font-serif text-xl text-white">Pickup Address & Contact</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Pickup Contact Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.pickup_name}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, pickup_name: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Store Owner Email
                  </label>
                  <input
                    type="email"
                    value={settingsForm.store_owner_email}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, store_owner_email: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Address Line 1
                  </label>
                  <input
                    type="text"
                    value={settingsForm.pickup_line1}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, pickup_line1: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Address Line 2
                  </label>
                  <input
                    type="text"
                    value={settingsForm.pickup_line2}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, pickup_line2: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Area
                  </label>
                  <input
                    type="text"
                    value={settingsForm.pickup_area}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, pickup_area: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    City
                  </label>
                  <input
                    type="text"
                    value={settingsForm.pickup_city}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, pickup_city: e.target.value }))
                    }
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-3 text-sm"
                  />
                </div>
              </div>
            </div>

            <Button
              type="submit"
              disabled={savingSettings}
              className="bg-primary text-black hover:bg-primary/90 rounded-none h-12 px-8 uppercase tracking-widest text-xs font-bold"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Check className="w-4 h-4 mr-2" />
              )}
              Save All Settings
            </Button>
          </form>
        )}

        {/* ==================== TAB 3: ORDERS ==================== */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(['all', 'paid', 'pending', 'unfulfilled', 'fulfilled'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setOrderFilter(f)}
                    className={`px-4 py-2 text-xs uppercase tracking-widest border ${
                      orderFilter === f
                        ? 'border-primary bg-primary/10 text-primary font-bold'
                        : 'border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <Button
                variant="outline"
                onClick={loadOrders}
                disabled={ordersLoading}
                className="border-white/20 text-white/80 hover:text-white rounded-none text-xs uppercase tracking-widest"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-2 ${ordersLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>

            {ordersLoading ? (
              <div className="py-16 text-center text-white/40">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-16 text-center border border-white/10 text-white/50 text-sm">
                No orders yet in this view.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="border border-white/10 bg-white/[0.02] p-5 md:p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm text-primary font-bold">
                            {order.reference}
                          </span>
                          <span
                            className={`text-[10px] uppercase tracking-widest px-2 py-0.5 font-bold ${
                              order.payment_status === 'paid'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-yellow-500/20 text-yellow-300'
                            }`}
                          >
                            {order.payment_provider} • {order.payment_status}
                          </span>
                          <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 bg-white/10 text-white/80">
                            {order.fulfillment_method}
                          </span>
                        </div>
                        <p className="text-xs text-white/40 mt-1">
                          {new Date(order.created_at).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-serif text-xl text-primary">
                          {order.charged_currency} {Number(order.amount_charged).toLocaleString()}
                        </span>
                        <select
                          value={order.fulfillment_status}
                          onChange={(e) =>
                            handleOrderFulfillmentChange(
                              order.id,
                              e.target.value as OrderRecord['fulfillment_status']
                            )
                          }
                          className="bg-[#141414] border border-white/20 text-white text-xs uppercase tracking-wider px-3 py-2"
                        >
                          <option value="unfulfilled">Unfulfilled</option>
                          <option value="ready">Ready</option>
                          <option value="fulfilled">Fulfilled</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div className="space-y-1.5">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest">Customer</p>
                        <p className="text-white font-medium">{order.buyer_name}</p>
                        <p className="text-white/70 text-xs">{order.buyer_email}</p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <a
                            href={`tel:${order.buyer_phone}`}
                            className="inline-flex items-center gap-1.5 text-xs border border-white/15 px-3 py-1.5 text-white/80 hover:border-primary hover:text-primary"
                          >
                            <Phone className="w-3.5 h-3.5" /> {order.buyer_phone}
                          </a>
                          <a
                            href={formatWhatsAppUrl(order.buyer_phone, order.buyer_name, order.reference)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-300 hover:bg-emerald-500/20"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Buyer
                          </a>
                        </div>
                        {order.delivery_address && (
                          <p className="text-xs text-yellow-200/80 pt-2">
                            <strong>Delivery Address:</strong> {order.delivery_address}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-white/40 text-[10px] uppercase tracking-widest">Items</p>
                        <ul className="space-y-1 text-xs text-white/80">
                          {(order.items || []).map((item, idx) => (
                            <li key={idx} className="flex justify-between gap-2">
                              <span>
                                {item.name} × {item.quantity}
                              </span>
                              <span className="text-primary">{item.price}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================== ADD / EDIT JEWELRY MODAL ==================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-[#0d0d0d] border border-white/15 p-6 md:p-8 my-8 relative">
            <button
              onClick={() => setEditingProduct(null)}
              className="absolute top-5 right-5 text-white/50 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-serif text-2xl text-white mb-6">
              {isNewProduct ? 'Add New Jewelry Piece' : 'Edit Jewelry Piece'}
            </h2>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-1.5">
                  Piece Name
                </label>
                <input
                  type="text"
                  required
                  value={editingProduct.name}
                  onChange={(e) =>
                    setEditingProduct((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                  }
                  placeholder="e.g. Royal Sovereign Gold Bangle"
                  className="w-full bg-white/5 border border-white/10 text-white px-4 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-1.5">
                    Category
                  </label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, category: e.target.value as ProductCategory } : prev
                      )
                    }
                    className="w-full bg-[#141414] border border-white/10 text-white px-3 py-2.5 text-sm"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-1.5">
                    Weight (Grams)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={editingProduct.weightInGrams}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, weightInGrams: e.target.value } : prev
                      )
                    }
                    placeholder="e.g. 5.40"
                    className="w-full bg-white/5 border border-white/10 text-white px-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              {previewWeight > 0 && (
                <div className="bg-primary/10 border border-primary/30 px-4 py-2.5 text-xs text-primary flex justify-between">
                  <span>Auto-calculated price:</span>
                  <span className="font-bold">
                    ₦{Math.round(previewNGN).toLocaleString()} • د.إ {previewAED.toFixed(2)} • $
                    {previewUSD.toFixed(2)}
                  </span>
                </div>
              )}

              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  placeholder="Short description of craftsmanship, finish, or karat..."
                  className="w-full bg-white/5 border border-white/10 text-white px-4 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-white/50 text-[10px] uppercase tracking-[0.2em] block mb-1.5">
                  Photo
                </label>
                <div className="flex items-center gap-3">
                  {editingProduct.image && (
                    <img
                      src={editingProduct.image}
                      alt="Preview"
                      className="w-16 h-16 object-cover border border-white/15"
                    />
                  )}
                  <label className="flex-1 border border-dashed border-white/25 hover:border-primary/60 p-3 text-center cursor-pointer text-xs text-white/70 flex items-center justify-center gap-2">
                    {uploadingImage ? (
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    ) : (
                      <Upload className="w-4 h-4 text-primary" />
                    )}
                    <span>{uploadingImage ? 'Uploading...' : 'Upload Photo from Phone / PC'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={editingProduct.image}
                  onChange={(e) =>
                    setEditingProduct((prev) => (prev ? { ...prev, image: e.target.value } : prev))
                  }
                  placeholder="Or paste image URL (/images/... or https://...)"
                  className="w-full bg-white/5 border border-white/10 text-white px-3 py-2 text-xs mt-2"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.inStock}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, inStock: e.target.checked } : prev
                      )
                    }
                    className="accent-primary"
                  />
                  In Stock (visible on store)
                </label>
                <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProduct.featured}
                    onChange={(e) =>
                      setEditingProduct((prev) =>
                        prev ? { ...prev, featured: e.target.checked } : prev
                      )
                    }
                    className="accent-primary"
                  />
                  Featured on Home Page
                </label>
              </div>

              <div className="flex gap-3 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingProduct(null)}
                  className="flex-1 border-white/20 text-white rounded-none h-11 uppercase tracking-widest text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingProduct || uploadingImage}
                  className="flex-1 bg-primary text-black hover:bg-primary/90 rounded-none h-11 uppercase tracking-widest text-xs font-bold"
                >
                  {savingProduct ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Piece'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
