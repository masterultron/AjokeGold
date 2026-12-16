import React, { useState } from 'react';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';
import {
  Loader2,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  Truck,
  Store,
  Mail,
  MapPin,
} from 'lucide-react';

export const Checkout = () => {
  const { subtotal, subtotalInUSD, formatPrice, cart, currency } = useCart();
  const { settings } = useStore();
  const [, setLocation] = useLocation();

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [method, setMethod] = useState<'stripe' | 'paypal'>('stripe');

  // Fulfillment (Pickup vs Delivery)
  const [fulfillment, setFulfillment] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  // Buyer info
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');

  const wasCancelled =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('cancelled') === '1';

  const formattedPickupAddress = [
    settings.pickup_name,
    settings.pickup_line1,
    settings.pickup_line2,
    settings.pickup_area,
    settings.pickup_city,
  ]
    .filter(Boolean)
    .join('\n');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (cart.length === 0) {
      setErrorMsg('Your cart is empty. Please add a piece before checking out.');
      return;
    }

    if (fulfillment === 'delivery') {
      const ok = window.confirm(
        'Please note: An additional delivery fee will be communicated to you separately and paid later, after your order is confirmed. Do you want to continue?'
      );
      if (!ok) return;
    }

    setIsProcessing(true);

    const payload = {
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim(),
      buyerPhone: buyerPhone.trim(),
      fulfillment,
      deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() || null : null,
      currency,
      items: cart.map((item) => ({
        id: item.product.id,
        quantity: item.quantity,
      })),
    };

    try {
      if (method === 'stripe') {
        const res = await fetch('/.netlify/functions/create-stripe-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Could not start Stripe checkout.');
        }
        window.location.href = data.url;
      } else {
        const res = await fetch('/.netlify/functions/create-paypal-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.approvalUrl) {
          throw new Error(data.error || 'Could not start PayPal checkout.');
        }
        window.location.href = data.approvalUrl;
      }
    } catch (err: any) {
      console.error('Checkout error:', err);
      setErrorMsg(err?.message || 'Unable to start payment. Please try again.');
      setIsProcessing(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] pt-32 pb-16 px-4 flex items-center justify-center">
        <div className="max-w-md w-full border border-white/10 p-10 text-center space-y-6">
          <h1 className="font-serif text-3xl text-white">Your Cart is Empty</h1>
          <p className="text-white/50 text-sm">
            Explore our collection to select your jewelry pieces before checking out.
          </p>
          <Button
            onClick={() => setLocation('/collections')}
            className="w-full bg-primary text-black hover:bg-primary/90 rounded-none h-12 uppercase tracking-widest text-xs font-bold"
          >
            Browse Collections
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] pt-24 pb-12 px-4 flex items-center justify-center font-sans">
      <div className="w-full max-w-2xl border border-white/10 bg-[#0a0a0a] p-8 md:p-12 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-primary"></div>

        <header className="mb-10 text-center">
          <h1 className="font-serif text-3xl text-white mb-2 tracking-tight">Checkout</h1>
          <p className="text-white/40 text-[10px] uppercase tracking-[0.3em]">
            Ajoke Gold International Security
          </p>
        </header>

        {wasCancelled && (
          <div className="mb-6 border border-yellow-500/30 bg-yellow-500/5 p-4 text-xs text-yellow-200 flex items-center gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />
            <span>Your previous payment was cancelled. You can review your details and try again below.</span>
          </div>
        )}

        <div className="flex justify-between items-center border-b border-white/10 pb-6 mb-10">
          <span className="text-white/60 uppercase tracking-widest text-xs font-semibold">
            Total Amount
          </span>
          <div className="text-right">
            <span className="text-primary font-serif text-3xl block">{formatPrice(subtotal)}</span>
            {method === 'paypal' && currency !== 'USD' && (
              <span className="text-white/40 text-xs">
                Charged via PayPal in USD (${subtotalInUSD.toFixed(2)})
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* BUYER INFO FIELDS */}
          <div className="space-y-4">
            <div>
              <label className="text-white/40 text-[10px] uppercase tracking-[0.2em] block mb-2">
                Full Name
              </label>
              <input
                type="text"
                placeholder="e.g. Amara Johnson"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                required
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/20 px-4 py-3 text-sm focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
            <div>
              <label className="text-white/40 text-[10px] uppercase tracking-[0.2em] block mb-2">
                Email Address
              </label>
              <input
                type="email"
                placeholder="e.g. amara@email.com"
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                required
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/20 px-4 py-3 text-sm focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
            <div>
              <label className="text-white/40 text-[10px] uppercase tracking-[0.2em] block mb-2">
                Phone / WhatsApp Number
              </label>
              <input
                type="tel"
                placeholder="e.g. +971 50 123 4567 or +234 801 234 5678"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                required
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/20 px-4 py-3 text-sm focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
          </div>

          {/* FULFILLMENT SELECTION */}
          <div>
            <p className="text-white/40 text-[10px] uppercase tracking-[0.2em] mb-3">
              Fulfillment Method
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFulfillment('pickup')}
                className={`flex flex-col items-center p-4 border transition-all ${
                  fulfillment === 'pickup'
                    ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(212,175,55,0.1)]'
                    : 'border-white/10 opacity-40 hover:opacity-100'
                }`}
              >
                <Store
                  className={`w-5 h-5 mb-2 ${
                    fulfillment === 'pickup' ? 'text-primary' : 'text-white'
                  }`}
                />
                <span className="text-[10px] uppercase tracking-widest text-white font-bold">
                  Pickup
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFulfillment('delivery')}
                className={`flex flex-col items-center p-4 border transition-all ${
                  fulfillment === 'delivery'
                    ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(212,175,55,0.1)]'
                    : 'border-white/10 opacity-40 hover:opacity-100'
                }`}
              >
                <Truck
                  className={`w-5 h-5 mb-2 ${
                    fulfillment === 'delivery' ? 'text-primary' : 'text-white'
                  }`}
                />
                <span className="text-[10px] uppercase tracking-widest text-white font-bold">
                  Delivery
                </span>
              </button>
            </div>

            {fulfillment === 'pickup' ? (
              <div className="mt-3 border border-primary/20 bg-primary/5 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="text-primary text-[10px] uppercase tracking-[0.2em] font-bold mb-2">
                      Pickup Location
                    </p>
                    <p className="text-white text-sm leading-relaxed whitespace-pre-line">
                      {formattedPickupAddress}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 border-t border-white/5 pt-3">
                  <Mail className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                  <p className="text-white/70 text-xs leading-relaxed">
                    A copy of this address will be sent to{' '}
                    <span className="text-primary font-bold">
                      {buyerEmail || 'your email address'}
                    </span>{' '}
                    once payment is confirmed.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="text-white/40 text-[10px] uppercase tracking-[0.2em] block mb-2">
                    Delivery Address
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Street, apartment/building, city, and country..."
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-white/20 px-4 py-3 text-sm focus:outline-none focus:border-primary/50 transition-colors"
                  />
                </div>
                <div className="border border-yellow-500/30 bg-yellow-500/5 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 mt-0.5 flex-shrink-0" />
                  <p className="text-white/70 text-xs leading-relaxed">
                    An additional <span className="text-yellow-300 font-bold">delivery fee</span>{' '}
                    will be communicated to you separately and paid{' '}
                    <span className="text-yellow-300 font-bold">later</span>, after your order is
                    confirmed.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* PAYMENT METHOD SELECTION */}
          <div>
            <p className="text-white/40 text-[10px] uppercase tracking-[0.2em] mb-3">
              Payment Method
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMethod('stripe')}
                className={`flex flex-col items-center p-4 border transition-all ${
                  method === 'stripe'
                    ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(212,175,55,0.1)]'
                    : 'border-white/10 opacity-40 hover:opacity-100'
                }`}
              >
                <CreditCard
                  className={`w-5 h-5 mb-2 ${
                    method === 'stripe' ? 'text-primary' : 'text-white'
                  }`}
                />
                <span className="text-[10px] uppercase tracking-widest text-white font-bold">
                  Card / Stripe
                </span>
                <span className="text-[9px] text-white/40 mt-0.5">Visa, Mastercard, Apple Pay</span>
              </button>

              <button
                type="button"
                onClick={() => setMethod('paypal')}
                className={`flex flex-col items-center p-4 border transition-all ${
                  method === 'paypal'
                    ? 'border-primary bg-primary/5 shadow-[0_0_15px_rgba(212,175,55,0.1)]'
                    : 'border-white/10 opacity-40 hover:opacity-100'
                }`}
              >
                <img
                  src="https://upload.wikimedia.org/wikipedia/commons/b/b5/PayPal.svg"
                  alt="PayPal"
                  className="h-5 mb-2"
                />
                <span className="text-[10px] uppercase tracking-widest text-white font-bold">
                  PayPal
                </span>
                <span className="text-[9px] text-white/40 mt-0.5">PayPal Balance or Card (USD)</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="py-8 border border-dashed border-white/10 bg-white/5 text-center px-6">
            <p className="text-white/70 text-sm leading-relaxed">
              You will be redirected to the secure{' '}
              <span className="text-primary font-bold uppercase">
                {method === 'stripe' ? 'Stripe' : 'PayPal'}
              </span>{' '}
              checkout portal to finalize your order.
            </p>
          </div>

          <Button
            type="submit"
            disabled={isProcessing}
            className="w-full bg-primary text-black hover:bg-primary/90 rounded-none h-14 uppercase tracking-[0.2em] font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <span className="flex items-center justify-center">
                <Loader2 className="animate-spin mr-2 w-4 h-4" /> Redirecting...
              </span>
            ) : (
              'Proceed to Payment'
            )}
          </Button>
        </form>

        <footer className="mt-12 flex items-center justify-center gap-2 text-white/20 text-[9px] uppercase tracking-[0.3em]">
          <ShieldCheck className="w-3 h-3 text-primary/50" /> Secure SSL Encrypted Gateway
        </footer>
      </div>
    </div>
  );
};
