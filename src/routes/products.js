const { Router } = require('express');
const pool = require('../db');
const { encodeCursor, decodeCursor } = require('../utils/cursor');

const router = Router();

/**
 * GET /api/products
 *
 * Keyset (cursor-based) pagination for browsing products newest-first.
 *
 * Query params:
 *   cursor   - opaque string from a previous response (omit for first page)
 *   limit    - items per page, 1-100 (default 20)
 *   category - filter by exact category name (optional)
 *
 * How it works:
 *   Instead of OFFSET (which is O(n) and unstable under writes), we use a
 *   WHERE clause that filters rows "after" the last row seen. The sort key
 *   is (updated_at DESC, id DESC), and the cursor carries the last row's
 *   updated_at + id. PostgreSQL's row-value comparison
 *   `(updated_at, id) < ($1, $2)` handles this in a single index seek.
 */
router.get('/products', async (req, res) => {
  try {
    // ── Parse & validate inputs ───────────────────────────────────
    let limit = parseInt(req.query.limit, 10) || 20;
    limit = Math.max(1, Math.min(limit, 100)); // clamp to [1, 100]

    const category = req.query.category || null;
    const cursorParam = req.query.cursor || null;

    let cursorValues = null;
    if (cursorParam) {
      try {
        cursorValues = decodeCursor(cursorParam);
      } catch (err) {
        return res.status(400).json({ error: 'Invalid cursor parameter' });
      }
    }

    // ── Build the query dynamically ───────────────────────────────
    // We fetch limit + 1 rows to detect if there is a next page.
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    // Cursor condition: rows "after" the last seen row
    if (cursorValues) {
      conditions.push(`(updated_at, id) < ($${paramIndex}, $${paramIndex + 1})`);
      params.push(cursorValues.updated_at, cursorValues.id);
      paramIndex += 2;
    }

    // Category filter
    if (category) {
      conditions.push(`category = $${paramIndex}`);
      params.push(category);
      paramIndex += 1;
    }

    const whereClause = conditions.length > 0
      ? 'WHERE ' + conditions.join(' AND ')
      : '';

    // Fetch one extra row to know if there's a next page
    params.push(limit + 1);

    const query = `
      SELECT id, name, category, price, created_at, updated_at
      FROM products
      ${whereClause}
      ORDER BY updated_at DESC, id DESC
      LIMIT $${paramIndex}
    `;

    const { rows } = await pool.query(query, params);

    // ── Determine next cursor ─────────────────────────────────────
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;

    let nextCursor = null;
    if (hasMore && data.length > 0) {
      const lastRow = data[data.length - 1];
      nextCursor = encodeCursor({
        updated_at: lastRow.updated_at.toISOString(),
        id: lastRow.id,
      });
    }

    // ── Respond ───────────────────────────────────────────────────
    res.json({
      data,
      pagination: {
        next_cursor: nextCursor,
        has_more: hasMore,
      },
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/categories
 *
 * Returns the distinct list of product categories.
 * Cached in memory for 60 seconds to avoid hitting the DB on every request.
 */
let categoriesCache = null;
let categoriesCacheTime = 0;
const CACHE_TTL_MS = 60_000;

router.get('/categories', async (req, res) => {
  try {
    const now = Date.now();
    if (!categoriesCache || now - categoriesCacheTime > CACHE_TTL_MS) {
      const { rows } = await pool.query(
        'SELECT DISTINCT category FROM products ORDER BY category'
      );
      categoriesCache = rows.map((r) => r.category);
      categoriesCacheTime = now;
    }

    res.json({ data: categoriesCache });
  } catch (err) {
    console.error('Error fetching categories:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
