import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ShoppingBag, Loader2, AlertTriangle } from 'lucide-react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { useCart } from '@/context/CartContext';

export const Success = () => {
  const [, setLocation] = useLocation();
  const { clearCart } = useCart();

  const [status, setStatus] = useState<'verifying' | 'confirmed' | 'error'>('verifying');
  const [reference, setReference] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const provider = params.get('provider');
    const sessionId = params.get('session_id');
    const paypalToken = params.get('token');

    async function verifyPayment() {
      try {
        if (provider === 'stripe' && sessionId) {
          const res = await fetch('/.netlify/functions/verify-stripe-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          });
          const data = await res.json();
          if (!res.ok || !data.paid) {
            throw new Error(data.error || 'We could not confirm your Stripe payment yet.');
          }
          setReference(data.reference || '');
          clearCart();
          setStatus('confirmed');
          return;
        }

        if (provider === 'paypal' && paypalToken) {
          const res = await fetch('/.netlify/functions/capture-paypal-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paypalOrderId: paypalToken }),
          });
          const data = await res.json();
          if (!res.ok || !data.paid) {
            throw new Error(data.error || 'We could not capture your PayPal payment.');
          }
          setReference(data.reference || '');
          clearCart();
          setStatus('confirmed');
          return;
        }

        // Direct visit without provider query params
        setStatus('confirmed');
      } catch (err: any) {
        console.error('Payment confirmation error:', err);
        setErrorMessage(err?.message || 'Payment verification failed.');
        setStatus('error');
      }
    }

    verifyPayment();
  }, [clearCart]);

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-6 text-center pt-28">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full border border-white/10 bg-black/40 p-10 shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-primary"></div>

        {status === 'verifying' && (
          <div className="py-8 space-y-4">
            <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
            <h1 className="font-serif text-2xl text-white">Confirming Your Payment</h1>
            <p className="text-white/50 text-sm">
              Please wait a moment while we finalize your Ajoke Gold order...
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-6">
            <div className="flex justify-center">
              <div className="w-16 h-16 rounded-full border border-yellow-500/50 flex items-center justify-center bg-yellow-500/10">
                <AlertTriangle className="w-8 h-8 text-yellow-400" />
              </div>
            </div>
            <h1 className="font-serif text-2xl text-white">Payment Pending Verification</h1>
            <p className="text-white/60 text-sm leading-relaxed">{errorMessage}</p>
            <Button
              onClick={() => setLocation('/checkout')}
              className="w-full bg-primary text-black hover:bg-primary/90 rounded-none h-12 uppercase tracking-widest text-xs font-bold"
            >
              Return to Checkout
            </Button>
          </div>
        )}

        {status === 'confirmed' && (
          <>
            <div className="flex justify-center mb-6">
              <div className="w-20 h-20 rounded-full border border-primary flex items-center justify-center bg-primary/5">
                <CheckCircle2 className="w-10 h-10 text-primary" />
              </div>
            </div>

            <h1 className="font-serif text-3xl text-white mb-4">Royal Order Confirmed</h1>
            {reference && (
              <p className="text-primary font-mono text-xs tracking-widest mb-4">
                REF: {reference}
              </p>
            )}
            <p className="text-white/60 mb-8 leading-relaxed text-sm">
              Your exquisite selection from Ajoke Gold International is confirmed. A confirmation
              email has been sent, and our concierge will follow up shortly.
            </p>

            <div className="space-y-4">
              <Button
                onClick={() => setLocation('/')}
                className="w-full bg-primary text-black hover:bg-primary/90 rounded-none h-12 uppercase tracking-widest text-xs font-bold"
              >
                Continue Shopping <ShoppingBag className="ml-2 w-4 h-4" />
              </Button>

              <button
                onClick={() => setLocation('/collections')}
                className="text-white/40 hover:text-white text-xs uppercase tracking-tighter transition-colors underline underline-offset-4"
              >
                View Collections
              </button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
};
