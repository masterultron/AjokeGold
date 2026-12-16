import { Handler } from '@netlify/functions';
import {
  SupportedCurrency,
  computeVerifiedCart,
  getSiteUrl,
  getStoreSettings,
  getSupabaseAdmin,
} from './_lib/storeBackend';

function getPayPalBaseUrl(): string {
  return process.env.PAYPAL_MODE === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
}

async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('PayPal is not configured on the server yet (missing PAYPAL_CLIENT_ID/SECRET).');
  }

  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PayPal auth failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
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

    const reference = `AJOKE-PP-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const usdTotal = verified.totalUSD.toFixed(2);

    const { data: orderRow, error: insertErr } = await supabase
      .from('orders')
      .insert({
        reference,
        payment_provider: 'paypal',
        payment_status: 'pending',
        fulfillment_status: 'unfulfilled',
        fulfillment_method: fulfillment === 'delivery' ? 'delivery' : 'pickup',
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        buyer_phone: buyerPhone,
        delivery_address: fulfillment === 'delivery' ? deliveryAddress : null,
        currency: safeCurrency,
        amount_aed: verified.totalAED,
        amount_charged: Number(usdTotal),
        charged_currency: 'USD',
        items: verified.items,
      })
      .select('id')
      .single();

    if (insertErr || !orderRow) {
      throw new Error(`Could not save pending order: ${insertErr?.message}`);
    }

    const accessToken = await getPayPalAccessToken();
    const siteUrl = getSiteUrl(event.headers);

    const ppRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: reference,
            custom_id: orderRow.id,
            description: 'Ajoke Gold International Jewelry Order',
            amount: {
              currency_code: 'USD',
              value: usdTotal,
            },
          },
        ],
        application_context: {
          brand_name: 'Ajoke Gold International',
          landing_page: 'NO_PREFERENCE',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'PAY_NOW',
          return_url: `${siteUrl}/success?provider=paypal`,
          cancel_url: `${siteUrl}/checkout?cancelled=1`,
        },
      }),
    });

    const ppData = (await ppRes.json()) as {
      id?: string;
      links?: Array<{ rel: string; href: string }>;
      message?: string;
    };

    if (!ppRes.ok || !ppData.id) {
      throw new Error(ppData.message || `PayPal order creation failed (${ppRes.status})`);
    }

    await supabase
      .from('orders')
      .update({ provider_session_id: ppData.id })
      .eq('id', orderRow.id);

    const approvalUrl = ppData.links?.find((l) => l.rel === 'approve')?.href;
    if (!approvalUrl) {
      throw new Error('PayPal did not return an approval URL.');
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        approvalUrl,
        orderId: ppData.id,
        reference,
      }),
    };
  } catch (err: any) {
    console.error('create-paypal-order error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Failed to create PayPal order.' }),
    };
  }
};
