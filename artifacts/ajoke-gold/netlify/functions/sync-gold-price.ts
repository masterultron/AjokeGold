import { Handler } from '@netlify/functions';
import { getSupabaseAdmin } from './_lib/storeBackend';
import { runGoldPriceSync } from './_lib/goldSync';

// Manual HTTP trigger called from /admin ("Sync Live Price Now").
export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  try {
    const supabase = getSupabaseAdmin();
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized.' }) };
    }

    const { data: userData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !userData?.user) {
      return { statusCode: 401, body: JSON.stringify({ error: 'Invalid admin session.' }) };
    }

    const body = JSON.parse(event.body || '{}');
    const result = await runGoldPriceSync(supabase, {
      force: true,
      karat: body.karat ? Number(body.karat) : undefined,
      markupPercent:
        body.markup_percent !== undefined ? Number(body.markup_percent) : undefined,
    });

    return {
      statusCode: 200,
      body: JSON.stringify(result),
    };
  } catch (err: any) {
    console.error('sync-gold-price error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Gold price sync failed.' }),
    };
  }
};
