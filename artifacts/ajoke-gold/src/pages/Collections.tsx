import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '@/context/StoreContext';
import { useCart } from '@/context/CartContext';
import { Plus, Search } from 'lucide-react';

const CATEGORIES = ["All", "Necklaces", "Rings", "Earrings & Pendants", "Bracelets", "Sets"];

export default function Collections() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const { inStockProducts, gramsToAED, isLoading } = useStore();
  const { formatPrice, addToCart } = useCart();

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inStockProducts.filter((p) => {
      const matchesCategory = activeCategory === "All" || p.category === activeCategory;
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [inStockProducts, activeCategory, searchQuery]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white pt-32 pb-24 px-6 md:px-12">
      <div className="max-w-7xl mx-auto">
        <header className="mb-12 text-center">
          <h1 className="text-4xl md:text-6xl font-serif text-white mb-6">The Collections</h1>
          <p className="text-white/60 max-w-2xl mx-auto leading-relaxed">
            Explore our meticulously curated selection of fine jewelry. Each piece is a masterpiece of design and craftsmanship.
          </p>
        </header>

        {/* Search */}
        <div className="max-w-md mx-auto mb-10 relative">
          <Search className="w-4 h-4 text-white/40 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search jewelry by name or style..."
            className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/30 pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-primary/50 transition-colors"
            data-testid="input-search-collections"
          />
        </div>

        {/* Filters */}
        <div className="flex overflow-x-auto no-scrollbar gap-8 justify-center border-b border-white/10 pb-6 mb-16">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`whitespace-nowrap uppercase tracking-widest text-sm transition-colors ${
                activeCategory === cat ? 'text-primary' : 'text-white/50 hover:text-white'
              }`}
              data-testid={`btn-category-${cat}`}
            >
              {cat}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-24 text-center text-white/40 uppercase tracking-widest text-xs">
            Loading collection...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-24 text-center text-white/50">
            No jewelry pieces match your filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 gap-y-16">
            {filteredProducts.map((product, i) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(i * 0.03, 0.3) }}
                className="group"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-white/5 mb-6">
                  <img
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />

                  {/* Hover overlay — desktop only */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 items-center justify-center hidden md:flex">
                    <button
                      onClick={() => addToCart(product)}
                      className="bg-primary text-black px-6 py-3 uppercase tracking-widest text-xs flex items-center gap-2 hover:bg-white hover:text-black transition-colors"
                      data-testid={`btn-add-cart-${product.id}`}
                    >
                      <Plus className="w-4 h-4" /> Add to Cart
                    </button>
                  </div>

                  {/* Always visible on mobile — bottom of image */}
                  <div className="absolute bottom-0 left-0 right-0 md:hidden">
                    <button
                      onClick={() => addToCart(product)}
                      className="w-full bg-primary text-black py-3 uppercase tracking-widest text-xs flex items-center justify-center gap-2 active:bg-white active:text-black transition-colors"
                      data-testid={`btn-add-cart-mobile-${product.id}`}
                    >
                      <Plus className="w-4 h-4" /> Add to Cart
                    </button>
                  </div>
                </div>

                <div className="text-center px-4">
                  <p className="text-white/40 text-xs uppercase tracking-widest mb-2">{product.category}</p>
                  <h3 className="font-serif text-lg text-white mb-2 leading-tight">{product.name}</h3>
                  <p className="text-primary tracking-wider">{formatPrice(gramsToAED(product.weightInGrams))}</p>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
