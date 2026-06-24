/**
 * Cursor utilities for keyset pagination.
 *
 * The cursor is an opaque Base64url-encoded JSON string containing the
 * values needed to resume pagination from a specific point:
 *   { updated_at: ISO-8601 string, id: UUID string }
 *
 * Base64url encoding keeps the cursor URL-safe and hides implementation
 * details from the client.
 */

/**
 * Encode a cursor from the last row's values.
 * @param {Object} payload
 * @param {string} payload.updated_at - ISO-8601 timestamp
 * @param {string} payload.id - UUID
 * @returns {string} Base64url-encoded cursor string
 */
function encodeCursor({ updated_at, id }) {
  const payload = JSON.stringify({ updated_at, id });
  return Buffer.from(payload).toString('base64url');
}

/**
 * Decode a cursor string back into its component values.
 * @param {string} cursor - Base64url-encoded cursor
 * @returns {{ updated_at: string, id: string }}
 * @throws {Error} If the cursor is malformed
 */
function decodeCursor(cursor) {
  try {
    const json = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(json);

    // Validate that the cursor contains the required fields
    if (!parsed.updated_at || !parsed.id) {
      throw new Error('Missing required cursor fields');
    }

    return {
      updated_at: parsed.updated_at,
      id: parsed.id,
    };
  } catch (err) {
    throw new Error('Invalid cursor: ' + err.message);
  }
}

module.exports = { encodeCursor, decodeCursor };
