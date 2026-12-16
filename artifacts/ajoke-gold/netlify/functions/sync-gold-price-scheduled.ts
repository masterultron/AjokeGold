import { Handler } from '@netlify/functions';
import { getSupabaseAdmin } from './_lib/storeBackend';
import { runGoldPriceSync } from './_lib/goldSync';

// Scheduled daily by netlify.toml ([functions."sync-gold-price-scheduled"]).
// Also keeps the Supabase free-tier database active so it never pauses.
export const handler: Handler = async () => {
  try {
    const supabase = getSupabaseAdmin();
    const result = await runGoldPriceSync(supabase, { force: false });
    return {
      statusCode: 200,
      body: JSON.stringify(result),
    };
  } catch (err: any) {
    console.error('sync-gold-price-scheduled error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err?.message || 'Scheduled gold sync failed.' }),
    };
  }
};
