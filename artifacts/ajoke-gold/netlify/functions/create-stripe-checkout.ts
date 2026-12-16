import { Handler } from '@netlify/functions';
import Stripe from 'stripe';
import {
  SupportedCurrency,
  computeVerifiedCart,
  getSiteUrl,
  getStoreSettings,
  getSupabaseAdmin,
} from './_lib/storeBackend';

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: 'Stripe is not configured on the server yet.' }),
      };
    }

    const body = JSON.parse(event.body || '{}');
    const {
      buyerName,
      buyerEmail,
      buyerPhone,
      fulfillment = 'pickup',
      deliveryAddress = null,
      currency = 'AED',
      items = [],
    } = body;

    if (!buyerName || !buyerEmail || !buyerPhone) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Name, email, and phone number are required.' }),
      };
    }

    const safeCurrency: SupportedCurrency = ['AED', 'USD', 'NGN'].includes(currency)
      ? currency
      : 'AED';

    const supabase = getSupabaseAdmin();
    const settings = await getStoreSettings(supabase);
    const verified = await computeVerifiedCart(supabase, settings, items, safeCurrency);

    const reference = `AJOKE-STR-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const { data: orderRow, error: insertErr } = await supabase
      .from('orders')
      .insert({
        reference,
        payment_provider: 'stripe',
        payment_status: 'pending',
        fulfillment_status: 'unfulfilled',
        fulfillment_method: fulfillment === 'delivery' ? 'delivery' : 'pickup',
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        delivery_address: fulfillment === 'delivery' ? deliveryAddress : null,
        currency: safeCurrency,
        amount_aed: verified.totalAED,
        amount_charged: verified.totalSelected,
        charged_currency: safeCurrency,
        items: verified.items,
      })
      .select('id')
      .single();

    if (insertErr || !orderRow) {
      throw new Error(`Could not save pending order: ${insertErr?.message}`);
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const siteUrl = getSiteUrl(event.headers);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: buyerEmail,
      client_reference_id: reference,
      line_items: verified.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: safeCurrency.toLowerCase(),
          unit_amount: Math.round(item.unitAmountSelected * 100),
          product_data: {
            name: item.name,
            description: `${item.weightInGrams}g Gold Jewelry`,
          },
        },
      })),
      metadata: {
        order_id: orderRow.id,
        reference,
        fulfillment,
      },
      success_url: `${siteUrl}/success?provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/checkout?cancelled=1`,
    });

    await supabase
      .from('orders')
      .update({ provider_session_id: session.id })
      .eq('id', orderRow.id);

    return {
      statusCode: 200,
      body: JSON.stringify({
        url: session.url,
        reference,
      }),
    };
  } catch (err: any) {
    console.error('create-stripe-checkout error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Failed to create Stripe checkout session.' }),
    };
  }
};
