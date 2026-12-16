import { Handler } from '@netlify/functions';
import Stripe from 'stripe';
import { getSupabaseAdmin, markOrderPaidAndNotify } from './_lib/storeBackend';

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      return { statusCode: 500, body: JSON.stringify({ error: 'Stripe is not configured.' }) };
    }

    const { sessionId } = JSON.parse(event.body || '{}');
    if (!sessionId) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing sessionId.' }) };
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return {
        statusCode: 200,
        body: JSON.stringify({ paid: false, status: session.payment_status }),
      };
    }

    const orderId = session.metadata?.order_id;
    const supabase = getSupabaseAdmin();

    if (orderId) {
      const result = await markOrderPaidAndNotify(supabase, orderId);
      if (result) {
        return {
          statusCode: 200,
          body: JSON.stringify({
            paid: true,
            reference: result.reference,
            buyerEmail: result.buyerEmail,
            fulfillment: result.fulfillment,
          }),
        };
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        paid: true,
        reference: session.client_reference_id || session.id,
        buyerEmail: session.customer_email,
      }),
    };
  } catch (err: any) {
    console.error('verify-stripe-session error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Failed to verify Stripe payment.' }),
    };
  }
};
