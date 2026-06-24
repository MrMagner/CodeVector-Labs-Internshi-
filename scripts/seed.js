/**
 * Seed script — generates 200,000 products using PostgreSQL COPY.
 *
 * Why COPY instead of INSERT?
 *   - INSERT in a loop: ~200K individual statements = minutes
 *   - Batch INSERT (multi-row VALUES): better, but still parses SQL per batch
 *   - COPY FROM STDIN: streams raw rows straight to the table's storage layer,
 *     bypassing the SQL parser. This is the fastest way to bulk-load Postgres.
 *
 * Usage:
 *   npm run seed
 *
 * Requires a running PostgreSQL instance and DATABASE_URL in .env
 */

require('dotenv').config();

const { Client } = require('pg');
const { from: copyFrom } = require('pg-copy-streams');
const { Readable } = require('stream');
const { randomUUID } = require('crypto');

// ── Configuration ──────────────────────────────────────────────────

const TOTAL_PRODUCTS = 200_000;

const CATEGORIES = [
  'Electronics',
  'Clothing',
  'Home & Kitchen',
  'Sports',
  'Books',
  'Beauty',
  'Toys',
  'Automotive',
  'Garden',
  'Food',
];

const ADJECTIVES = [
  'Premium', 'Classic', 'Ultra', 'Eco', 'Pro',
  'Elite', 'Smart', 'Compact', 'Deluxe', 'Essential',
  'Advanced', 'Vintage', 'Modern', 'Slim', 'Heavy-Duty',
  'Portable', 'Wireless', 'Organic', 'Luxury', 'Budget',
];

const MATERIALS = [
  'Leather', 'Steel', 'Cotton', 'Bamboo', 'Silicone',
  'Carbon', 'Ceramic', 'Titanium', 'Wool', 'Glass',
  'Copper', 'Linen', 'Rubber', 'Marble', 'Oak',
];

const PRODUCT_TYPES = [
  'Wallet', 'Watch', 'Headphones', 'Backpack', 'Bottle',
  'Keyboard', 'Lamp', 'Chair', 'Sneakers', 'Jacket',
  'Sunglasses', 'Notebook', 'Speaker', 'Mug', 'Pillow',
  'Candle', 'Brush', 'Toolkit', 'Blanket', 'Camera',
];

// ── Helper functions ───────────────────────────────────────────────

function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomPrice() {
  // Random price between 1.99 and 999.99
  return (Math.random() * 998 + 1.99).toFixed(2);
}

function randomTimestamp(baseMs, rangeMs) {
  return new Date(baseMs - Math.random() * rangeMs).toISOString();
}

/**
 * Generate a tab-separated row for COPY.
 * Columns: id, name, category, price, created_at, updated_at
 */
function generateRow() {
  const id = randomUUID();
  const name = `${randomElement(ADJECTIVES)} ${randomElement(MATERIALS)} ${randomElement(PRODUCT_TYPES)}`;
  const category = randomElement(CATEGORIES);
  const price = randomPrice();

  const now = Date.now();
  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  // created_at: random point in the last year
  const createdAtMs = now - Math.random() * oneYearMs;
  const created_at = new Date(createdAtMs).toISOString();

  // updated_at: created_at + up to 30 days (but not in the future)
  const updatedAtMs = Math.min(createdAtMs + Math.random() * thirtyDaysMs, now);
  const updated_at = new Date(updatedAtMs).toISOString();

  // Tab-separated values for COPY
  return `${id}\t${name}\t${category}\t${price}\t${created_at}\t${updated_at}\n`;
}

// ── Main seed function ─────────────────────────────────────────────

async function seed() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  console.log('Connected to PostgreSQL.');
  console.log(`Seeding ${TOTAL_PRODUCTS.toLocaleString()} products...\n`);

  // ── 1. Create table (drop if exists for re-runnability) ─────────
  console.log('Creating products table...');
  await client.query(`
    DROP TABLE IF EXISTS products;

    CREATE TABLE products (
      id          UUID PRIMARY KEY,
      name        VARCHAR(255) NOT NULL,
      category    VARCHAR(100) NOT NULL,
      price       NUMERIC(10, 2) NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // ── 2. Stream 200K rows via COPY ────────────────────────────────
  console.log('Streaming rows via COPY...');
  const startTime = Date.now();

  await new Promise((resolve, reject) => {
    const stream = client.query(
      copyFrom('COPY products (id, name, category, price, created_at, updated_at) FROM STDIN')
    );

    // Create a readable stream that generates rows on-the-fly
    let rowsGenerated = 0;
    const readable = new Readable({
      read() {
        // Push rows in chunks of 1000 for efficiency
        const chunkSize = 1000;
        for (let i = 0; i < chunkSize && rowsGenerated < TOTAL_PRODUCTS; i++) {
          this.push(generateRow());
          rowsGenerated++;
        }

        // Log progress every 50K rows
        if (rowsGenerated % 50_000 === 0) {
          console.log(`  Generated ${rowsGenerated.toLocaleString()} / ${TOTAL_PRODUCTS.toLocaleString()} rows...`);
        }

        // Signal end of stream
        if (rowsGenerated >= TOTAL_PRODUCTS) {
          this.push(null);
        }
      },
    });

    stream.on('finish', resolve);
    stream.on('error', reject);
    readable.on('error', reject);

    readable.pipe(stream);
  });

  const insertTime = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\nInserted ${TOTAL_PRODUCTS.toLocaleString()} rows in ${insertTime}s`);

  // ── 3. Create indexes ───────────────────────────────────────────
  console.log('\nCreating indexes...');
  const indexStart = Date.now();

  // Primary pagination index (newest first)
  await client.query(`
    CREATE INDEX idx_products_pagination 
    ON products (updated_at DESC, id DESC);
  `);

  // Category + pagination compound index
  await client.query(`
    CREATE INDEX idx_products_category_pagination 
    ON products (category, updated_at DESC, id DESC);
  `);

  const indexTime = ((Date.now() - indexStart) / 1000).toFixed(2);
  console.log(`Indexes created in ${indexTime}s`);

  // ── 4. Verify ───────────────────────────────────────────────────
  const { rows } = await client.query('SELECT COUNT(*) AS count FROM products');
  console.log(`\n✓ Verification: ${parseInt(rows[0].count).toLocaleString()} products in database`);

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`✓ Total seed time: ${totalTime}s`);

  await client.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
