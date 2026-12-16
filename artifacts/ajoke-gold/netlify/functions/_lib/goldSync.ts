import type { SupabaseClient } from '@supabase/supabase-js';
import { getStoreSettings } from './storeBackend';

const GRAMS_PER_TROY_OUNCE = 31.1034768;

async function fetchLiveGoldAndFx(): Promise<{
  xauUsdPerOz: number;
  usdToAed: number;
  usdToNgn: number;
}> {
  const [goldRes, fxRes] = await Promise.all([
    fetch('https://api.gold-api.com/price/XAU'),
    fetch('https://open.er-api.com/v6/latest/USD'),
  ]);

  if (!goldRes.ok) {
    throw new Error(`Gold price API returned ${goldRes.status}`);
  }
  if (!fxRes.ok) {
    throw new Error(`Exchange rate API returned ${fxRes.status}`);
  }

  const goldData = (await goldRes.json()) as { price?: number };
  const fxData = (await fxRes.json()) as { rates?: { AED?: number; NGN?: number } };

  const xauUsdPerOz = Number(goldData.price);
  const usdToAed = Number(fxData.rates?.AED);
  const usdToNgn = Number(fxData.rates?.NGN);

  if (!xauUsdPerOz || !usdToAed || !usdToNgn) {
    throw new Error('Unexpected response from live gold or FX API.');
  }

  return { xauUsdPerOz, usdToAed, usdToNgn };
}

export async function runGoldPriceSync(
  supabase: SupabaseClient,
  options: { force?: boolean; karat?: number; markupPercent?: number } = {}
) {
  const settings = await getStoreSettings(supabase);

  if (!options.force && !settings.auto_sync_gold) {
    return { skipped: true as const, reason: 'auto_sync_gold is disabled' };
  }

  const karat = options.karat || settings.karat || 18;
  const markupPercent =
    options.markupPercent !== undefined ? options.markupPercent : settings.markup_percent;

  const { xauUsdPerOz, usdToAed, usdToNgn } = await fetchLiveGoldAndFx();

  const pureUsdPerGram = xauUsdPerOz / GRAMS_PER_TROY_OUNCE;
  const karatRatio = Math.min(24, Math.max(1, karat)) / 24;
  const retailUsdPerGram = pureUsdPerGram * karatRatio * (1 + Math.max(0, markupPercent) / 100);
  const goldPricePerGramNgn = Math.round(retailUsdPerGram * usdToNgn);

  const rateUsdPerAed = Number((1 / usdToAed).toFixed(6));
  const rateNgnPerAed = Number((usdToNgn / usdToAed).toFixed(4));

  const { error: updateErr } = await supabase
    .from('store_settings')
    .update({
      gold_price_per_gram_ngn: goldPricePerGramNgn,
      karat,
      markup_percent: markupPercent,
      rate_usd_per_aed: rateUsdPerAed,
      rate_ngn_per_aed: rateNgnPerAed,
      last_gold_sync_at: new Date().toISOString(),
    })
    .eq('id', 1);

  if (updateErr) {
    throw new Error(`Failed to update store_settings: ${updateErr.message}`);
  }

  return {
    skipped: false as const,
    ok: true,
    gold_price_per_gram_ngn: goldPricePerGramNgn,
    rate_usd_per_aed: rateUsdPerAed,
    rate_ngn_per_aed: rateNgnPerAed,
    xau_usd_per_oz: xauUsdPerOz,
  };
}
