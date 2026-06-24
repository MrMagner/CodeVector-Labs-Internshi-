# Product Browser API

A fast, cursor-paginated backend for browsing ~200,000 products with category filtering.

## What I chose and why

| Decision | Choice | Rationale |
|:---|:---|:---|
| **Language** | Node.js | Excellent async I/O, fast JSON serialization, great ecosystem |
| **Framework** | Express.js | Lightweight, no magic — easy to understand and explain |
| **Database** | PostgreSQL | Native tuple comparison for keyset pagination, `COPY` for fast bulk inserts, rock-solid ACID |
| **Pagination** | Cursor-based (keyset) | O(log n) performance via index seek, stable under concurrent writes |
| **ORM** | None (raw SQL) | Full control over the critical pagination query; no ORM overhead or surprises |
| **Seed method** | `COPY FROM STDIN` via `pg-copy-streams` | ~200K rows in < 5 seconds vs minutes with individual INSERTs |

## The core problem: stable, fast pagination

**Offset pagination fails** for two reasons:
1. `OFFSET 190000` scans and discards 190K rows — gets slower the deeper you go
2. If new products are inserted while browsing, offset positions shift → duplicates and gaps

**Keyset pagination solves both:**
- Uses `WHERE (updated_at, id) < ($cursor_values)` — PostgreSQL index-seeks directly to the right position
- The cursor is a specific point in sorted data, not a row count — inserts don't shift it

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL 14+

### Local development

```bash
# 1. Clone and install
npm install

# 2. Create database
createdb product_browser

# 3. Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL if different from default

# 4. Seed 200K products
npm run seed

# 5. Start the server
npm run dev
# Open http://localhost:3000
```

### API

```
GET /api/products?cursor=<string>&limit=<int>&category=<string>
GET /api/categories
GET /api/health
```

## What I'd improve with more time

- **Backward pagination** — add `prev_cursor` for navigating to previous pages
- **Full-text search** — add `pg_trgm` index on product name for fuzzy search
- **Rate limiting** — prevent abuse of the API
- **Integration tests** — automated test suite that verifies pagination correctness and stability under concurrent writes
- **Connection pooling tuning** — configure pool size based on expected load
- **Caching layer** — Redis for category list and hot pages

## AI usage

I used AI (Gemini in Antigravity IDE) to help with:
- **Planning the architecture** — discussed cursor-based vs offset pagination tradeoffs
- **Generating boilerplate** — Express setup, file structure, CSS styling
- **Seed script optimization** — the `pg-copy-streams` approach for bulk insertion

Things I verified and understood:
- The keyset pagination SQL pattern and why tuple comparison works
- Index design — why `(updated_at DESC, id DESC)` composite index is needed
- The `COPY` protocol — how streaming rows bypasses SQL parsing for speed
