import { Handler } from '@netlify/functions';
import { getSupabaseAdmin, markOrderPaidAndNotify } from './_lib/storeBackend';

function getPayPalBaseUrl(): string {
  return process.env.PAYPAL_MODE === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
}

async function getPayPalAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('PayPal is not configured on the server.');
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
    throw new Error(`PayPal auth failed (${res.status})`);
  }

  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const { paypalOrderId } = JSON.parse(event.body || '{}');
    if (!paypalOrderId) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing paypalOrderId.' }) };
    }

    const accessToken = await getPayPalAccessToken();
    const captureRes = await fetch(
      `${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const captureData = (await captureRes.json()) as {
      status?: string;
      details?: Array<{ issue?: string }>;
      message?: string;
    };

    const alreadyCaptured = captureData.details?.some(
      (d) => d.issue === 'ORDER_ALREADY_CAPTURED'
    );

    if (!captureRes.ok && !alreadyCaptured) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          paid: false,
          error: captureData.message || 'PayPal payment could not be captured.',
        }),
      };
    }

    if (captureData.status !== 'COMPLETED' && !alreadyCaptured) {
      return {
        statusCode: 200,
        body: JSON.stringify({ paid: false, status: captureData.status }),
      };
    }

    const supabase = getSupabaseAdmin();
    const { data: order } = await supabase
      .from('orders')
      .select('id, reference, buyer_email, fulfillment_method')
      .eq('provider_session_id', paypalOrderId)
      .maybeSingle();

    if (order) {
      const result = await markOrderPaidAndNotify(supabase, order.id);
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
      body: JSON.stringify({ paid: true, reference: paypalOrderId }),
    };
  } catch (err: any) {
    console.error('capture-paypal-order error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Failed to capture PayPal payment.' }),
    };
  }
};
