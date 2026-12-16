import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

export type SupportedCurrency = 'AED' | 'USD' | 'NGN';

export interface BackendStoreSettings {
  gold_price_per_gram_ngn: number;
  auto_sync_gold: boolean;
  karat: number;
  markup_percent: number;
  rate_usd_per_aed: number;
  rate_ngn_per_aed: number;
  pickup_name: string;
  pickup_line1: string;
  pickup_line2: string;
  pickup_area: string;
  pickup_city: string;
  store_owner_email: string;
}

export interface RequestedCartItem {
  id: string;
  quantity: number;
}

export interface VerifiedLineItem {
  id: string;
  name: string;
  quantity: number;
  weightInGrams: number;
  unitAmountAED: number;
  unitAmountSelected: number;
  unitAmountUSD: number;
  price: string;
}

const DEFAULT_SETTINGS: BackendStoreSettings = {
  gold_price_per_gram_ngn: 180000,
  auto_sync_gold: true,
  karat: 18,
  markup_percent: 15,
  rate_usd_per_aed: 0.272294,
  rate_ngn_per_aed: 365.5,
  pickup_name: 'Abdul Bari',
  pickup_line1: '5 Building, 92, 24 Street, 146',
  pickup_line2: 'Omar Bin Al Khattab Road',
  pickup_area: 'Al Murar, Deira',
  pickup_city: 'Dubai Municipality',
  store_owner_email: process.env.STORE_OWNER_EMAIL || 'ajbeautystore756@gmail.com',
};

const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  AED: 'د.إ',
  USD: '$',
  NGN: '₦',
};

export function getSiteUrl(headers?: Record<string, string | undefined>): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  if (process.env.URL) return process.env.URL.replace(/\/$/, '');
  const origin = headers?.origin || headers?.Origin;
  if (origin) return origin.replace(/\/$/, '');
  return 'https://ajoke-gold-international.netlify.app';
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getStoreSettings(supabase: SupabaseClient): Promise<BackendStoreSettings> {
  const { data } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (!data) return DEFAULT_SETTINGS;

  return {
    ...DEFAULT_SETTINGS,
    ...data,
    gold_price_per_gram_ngn: Number(data.gold_price_per_gram_ngn) || DEFAULT_SETTINGS.gold_price_per_gram_ngn,
    karat: Number(data.karat) || DEFAULT_SETTINGS.karat,
    markup_percent: Number(data.markup_percent ?? DEFAULT_SETTINGS.markup_percent),
    rate_usd_per_aed: Number(data.rate_usd_per_aed) || DEFAULT_SETTINGS.rate_usd_per_aed,
    rate_ngn_per_aed: Number(data.rate_ngn_per_aed) || DEFAULT_SETTINGS.rate_ngn_per_aed,
    store_owner_email: data.store_owner_email || DEFAULT_SETTINGS.store_owner_email,
  };
}

export async function computeVerifiedCart(
  supabase: SupabaseClient,
  settings: BackendStoreSettings,
  requestedItems: RequestedCartItem[],
  currency: SupportedCurrency
): Promise<{
  items: VerifiedLineItem[];
  totalAED: number;
  totalSelected: number;
  totalUSD: number;
}> {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error('Cart is empty.');
  }

  const ids = requestedItems.map((i) => i.id);
  const { data: dbProducts, error } = await supabase
    .from('products')
    .select('id, name, weight_in_grams, in_stock')
    .in('id', ids);

  if (error) {
    throw new Error(`Failed to verify products: ${error.message}`);
  }

  const productMap = new Map((dbProducts || []).map((p) => [p.id, p]));
  const rateForCurrency =
    currency === 'AED'
      ? 1
      : currency === 'USD'
        ? settings.rate_usd_per_aed
        : settings.rate_ngn_per_aed;

  const items: VerifiedLineItem[] = [];
  let totalAED = 0;
  let totalSelected = 0;
  let totalUSD = 0;

  for (const reqItem of requestedItems) {
    const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
    const product = productMap.get(reqItem.id);
    if (!product) {
      throw new Error(`Product "${reqItem.id}" was not found in the catalog.`);
    }
    if (!product.in_stock) {
      throw new Error(`"${product.name}" is currently out of stock.`);
    }

    const weight = Number(product.weight_in_grams);
    const unitAED = (weight * settings.gold_price_per_gram_ngn) / settings.rate_ngn_per_aed;
    const unitSelected = Number((unitAED * rateForCurrency).toFixed(2));
    const unitUSD = Number((unitAED * settings.rate_usd_per_aed).toFixed(2));

    totalAED += unitAED * qty;
    totalSelected += unitSelected * qty;
    totalUSD += unitUSD * qty;

    items.push({
      id: product.id,
      name: product.name,
      quantity: qty,
      weightInGrams: weight,
      unitAmountAED: Number(unitAED.toFixed(2)),
      unitAmountSelected: unitSelected,
      unitAmountUSD: unitUSD,
      price: `${CURRENCY_SYMBOLS[currency]} ${unitSelected.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
    });
  }

  return {
    items,
    totalAED: Number(totalAED.toFixed(2)),
    totalSelected: Number(totalSelected.toFixed(2)),
    totalUSD: Number(totalUSD.toFixed(2)),
  };
}

export async function markOrderPaidAndNotify(
  supabase: SupabaseClient,
  orderId: string
): Promise<{ alreadySent: boolean; reference: string; buyerEmail: string; fulfillment: string } | null> {
  const { data: order, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !order) {
    console.error('Order lookup failed:', error?.message);
    return null;
  }

  if (order.payment_status !== 'paid') {
    await supabase
      .from('orders')
      .update({ payment_status: 'paid' })
      .eq('id', orderId);
  }

  if (order.email_sent) {
    return {
      alreadySent: true,
      reference: order.reference,
      buyerEmail: order.buyer_email,
      fulfillment: order.fulfillment_method,
    };
  }

  const settings = await getStoreSettings(supabase);
  await sendOrderEmails(order, settings);

  await supabase
    .from('orders')
    .update({ email_sent: true })
    .eq('id', orderId);

  return {
    alreadySent: false,
    reference: order.reference,
    buyerEmail: order.buyer_email,
    fulfillment: order.fulfillment_method,
  };
}

async function sendOrderEmails(order: any, settings: BackendStoreSettings): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.warn('RESEND_API_KEY not set — skipping order confirmation emails.');
    return;
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
  const ownerEmail = process.env.STORE_OWNER_EMAIL || settings.store_owner_email;
  const isPickup = order.fulfillment_method === 'pickup';

  const itemRows = (order.items || [])
    .map(
      (item: { name: string; quantity: number; price: string }) => `
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 10px;">${item.name}</td>
          <td style="padding: 10px; text-align: center;">${item.quantity}</td>
          <td style="padding: 10px; text-align: right;">${item.price}</td>
        </tr>`
    )
    .join('');

  const pickupHtml = `
    <div style="background: #fafafa; border-left: 4px solid #b8860b; padding: 16px 20px; margin: 16px 0; line-height: 1.7;">
      <strong>${settings.pickup_name}</strong><br/>
      ${settings.pickup_line1}<br/>
      ${settings.pickup_line2}<br/>
      ${settings.pickup_area}<br/>
      ${settings.pickup_city}
    </div>
  `;

  const emails: Promise<unknown>[] = [];

  if (ownerEmail) {
    emails.push(
      resend.emails.send({
        from: fromEmail,
        to: ownerEmail,
        subject: `New ${isPickup ? 'Pickup' : 'Delivery'} Order (${order.reference}) from ${order.buyer_name}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #b8860b;">New Paid Order on Ajoke Gold!</h2>
            <p><strong>Reference:</strong> ${order.reference} (${String(order.payment_provider).toUpperCase()})</p>
            <p><strong>Total Paid:</strong> ${order.charged_currency} ${Number(order.amount_charged).toLocaleString()}</p>
            <p><strong>Fulfillment:</strong> ${isPickup ? 'Pickup' : 'Delivery (quote delivery fee to buyer)'}</p>
            ${order.delivery_address ? `<p><strong>Delivery Address:</strong><br/>${String(order.delivery_address).replace(/\n/g, '<br/>')}</p>` : ''}
            <h3 style="color: #555;">Customer Details</h3>
            <p>Name: ${order.buyer_name}<br/>Email: ${order.buyer_email}<br/>Phone: ${order.buyer_phone}</p>
            <h3 style="color: #555;">Items Ordered</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f9f9f9;">
                  <th style="padding: 10px; text-align: left;">Item</th>
                  <th style="padding: 10px; text-align: center;">Qty</th>
                  <th style="padding: 10px; text-align: right;">Price</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>
          </div>
        `,
      })
    );
  }

  if (order.buyer_email) {
    emails.push(
      resend.emails.send({
        from: fromEmail,
        to: order.buyer_email,
        subject: isPickup
          ? `Your Ajoke Gold Order (${order.reference}) — Pickup Details`
          : `Your Ajoke Gold Order (${order.reference}) — Confirmed`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #b8860b;">Thank you for your order, ${order.buyer_name}!</h2>
            <p>Your payment of <strong>${order.charged_currency} ${Number(order.amount_charged).toLocaleString()}</strong> has been confirmed.</p>
            ${
              isPickup
                ? `<p>You can pick up your order at the address below:</p>${pickupHtml}`
                : `<div style="background: #fff8e1; border-left: 4px solid #b8860b; padding: 16px 20px; margin: 16px 0; line-height: 1.6;">
                    We will contact you shortly at <strong>${order.buyer_email}</strong> or <strong>${order.buyer_phone}</strong> to confirm your delivery schedule and separate delivery fee.
                  </div>`
            }
            <h3 style="color: #555;">Items Ordered</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f9f9f9;">
                  <th style="padding: 10px; text-align: left;">Item</th>
                  <th style="padding: 10px; text-align: center;">Qty</th>
                  <th style="padding: 10px; text-align: right;">Price</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>
            <p style="margin-top: 20px; color: #666; font-size: 13px;">Reference: ${order.reference}</p>
          </div>
        `,
      })
    );
  }

  const results = await Promise.allSettled(emails);
  results.forEach((r) => {
    if (r.status === 'rejected') {
      console.error('Order email failed:', r.reason);
    }
  });
}
