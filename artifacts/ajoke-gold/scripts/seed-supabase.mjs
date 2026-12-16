import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load .env.local or .env if present (without external dotenv dependency)
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.join(rootDir, envFile);
  if (fs.existsSync(fullPath)) {
    for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in environment or .env.local.'
  );
  process.exit(1);
}

const productsSourcePath = path.join(rootDir, 'src', 'data', 'products.ts');
const source = fs.readFileSync(productsSourcePath, 'utf8');

const arrayMatch = source.match(/export const products:\s*Product\[\]\s*=\s*(\[[\s\S]*\]);/);
if (!arrayMatch) {
  console.error('Could not parse products array from src/data/products.ts');
  process.exit(1);
}

// Safely evaluate the static array literal from src/data/products.ts
const staticProducts = new Function(`return ${arrayMatch[1]};`)();

const rows = staticProducts.map((p, index) => ({
  id: p.id,
  name: p.name,
  description: p.description || '',
  category: p.category,
  image_url: p.image,
  weight_in_grams: Number(p.weightInGrams),
  in_stock: true,
  featured: index < 3,
}));

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

const BATCH_SIZE = 100;
let inserted = 0;

for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  const { error } = await supabase
    .from('products')
    .upsert(batch, { onConflict: 'id' });

  if (error) {
    console.error(`Failed on batch ${i / BATCH_SIZE + 1}:`, error.message);
    process.exit(1);
  }
  inserted += batch.length;
  console.log(`Seeded ${inserted}/${rows.length} products...`);
}

console.log(`Done! ${inserted} products are now in Supabase.`);
