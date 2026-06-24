/**
 * Client-side app — fetches products from the API and renders them
 * with cursor-based pagination and category filtering.
 */

// ── State ──────────────────────────────────────────────────────────
const state = {
  products: [],
  nextCursor: null,
  hasMore: true,
  loading: false,
  category: '',
  limit: 20,
  totalLoaded: 0,
};

// ── DOM Elements ───────────────────────────────────────────────────
const grid = document.getElementById('product-grid');
const skeleton = document.getElementById('skeleton-loader');
const loadMoreWrapper = document.getElementById('load-more-wrapper');
const btnLoadMore = document.getElementById('btn-load-more');
const emptyState = document.getElementById('empty-state');
const categoryFilter = document.getElementById('category-filter');
const pageSizeSelect = document.getElementById('page-size');
const loadedCountBadge = document.getElementById('loaded-count');
const responseTimeBadge = document.getElementById('response-time');

// ── API ────────────────────────────────────────────────────────────

/**
 * Fetch a page of products from the API.
 * Returns { data, pagination: { next_cursor, has_more } }
 */
async function fetchProducts(cursor = null, limit = 20, category = '') {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  params.set('limit', limit);
  if (category) params.set('category', category);

  const response = await fetch(`/api/products?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json();
}

/**
 * Fetch the list of categories from the API.
 */
async function fetchCategories() {
  const response = await fetch('/api/categories');
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json();
}

// ── Rendering ──────────────────────────────────────────────────────

/**
 * Format an ISO date string to a readable format.
 */
function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format price with dollar sign and commas.
 */
function formatPrice(price) {
  return `$${parseFloat(price).toFixed(2)}`;
}

/**
 * Create a product card element.
 */
function createProductCard(product, index) {
  const card = document.createElement('div');
  card.className = 'product-card';
  card.style.animationDelay = `${index * 0.03}s`;

  card.innerHTML = `
    <span class="card-category">${escapeHtml(product.category)}</span>
    <div class="card-name">${escapeHtml(product.name)}</div>
    <div class="card-price">${formatPrice(product.price)}</div>
    <div class="card-meta">
      <span>Created: ${formatDate(product.created_at)}</span>
      <span>Updated: ${formatDate(product.updated_at)}</span>
    </div>
    <div class="card-id">${product.id}</div>
  `;

  return card;
}

/**
 * Escape HTML special characters to prevent XSS.
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Render a batch of products into the grid.
 */
function renderProducts(products, append = true) {
  if (!append) {
    grid.innerHTML = '';
  }

  products.forEach((product, i) => {
    grid.appendChild(createProductCard(product, i));
  });
}

/**
 * Update the UI state (badges, buttons, empty state).
 */
function updateUI() {
  // Update loaded count
  loadedCountBadge.textContent = `${state.totalLoaded.toLocaleString()} loaded`;

  // Show/hide load more button
  loadMoreWrapper.style.display = state.hasMore ? 'flex' : 'none';

  // Show/hide empty state
  emptyState.style.display = state.totalLoaded === 0 && !state.loading ? 'block' : 'none';
}

// ── Actions ────────────────────────────────────────────────────────

/**
 * Load the next page of products.
 */
async function loadMore() {
  if (state.loading || !state.hasMore) return;

  state.loading = true;
  skeleton.style.display = 'grid';
  btnLoadMore.disabled = true;
  btnLoadMore.textContent = 'Loading...';

  try {
    const start = performance.now();
    const result = await fetchProducts(state.nextCursor, state.limit, state.category);
    const elapsed = Math.round(performance.now() - start);

    responseTimeBadge.textContent = `${elapsed}ms`;

    state.nextCursor = result.pagination.next_cursor;
    state.hasMore = result.pagination.has_more;
    state.totalLoaded += result.data.length;

    renderProducts(result.data, true);
  } catch (err) {
    console.error('Failed to load products:', err);
    responseTimeBadge.textContent = 'Error';
  } finally {
    state.loading = false;
    skeleton.style.display = 'none';
    btnLoadMore.disabled = false;
    btnLoadMore.innerHTML = 'Load More <span class="btn-arrow">↓</span>';
    updateUI();
  }
}

/**
 * Reset and reload products (e.g., when filters change).
 */
async function resetAndLoad() {
  state.products = [];
  state.nextCursor = null;
  state.hasMore = true;
  state.totalLoaded = 0;
  grid.innerHTML = '';
  await loadMore();
}

/**
 * Populate the category filter dropdown.
 */
async function loadCategories() {
  try {
    const result = await fetchCategories();
    result.data.forEach((cat) => {
      const option = document.createElement('option');
      option.value = cat;
      option.textContent = cat;
      categoryFilter.appendChild(option);
    });
  } catch (err) {
    console.error('Failed to load categories:', err);
  }
}

// ── Event Listeners ────────────────────────────────────────────────

btnLoadMore.addEventListener('click', loadMore);

categoryFilter.addEventListener('change', (e) => {
  state.category = e.target.value;
  resetAndLoad();
});

pageSizeSelect.addEventListener('change', (e) => {
  state.limit = parseInt(e.target.value, 10);
  resetAndLoad();
});

// ── Init ───────────────────────────────────────────────────────────

async function init() {
  await loadCategories();
  await loadMore();
}

init();
