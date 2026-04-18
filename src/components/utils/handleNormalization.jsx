/**
 * Normalize a handle for use in public URLs
 * Rules:
 * - Trim whitespace
 * - Remove leading @ if present
 * - Convert to lowercase
 * - Keep underscores unchanged
 */
export function normalizeHandle(handle) {
  if (!handle || typeof handle !== 'string') return null;
  return handle.trim().replace(/^@/, '').toLowerCase();
}

/**
 * Get the public URL path for a handle
 * @param {string} handle - The user/channel handle (with or without @)
 * @returns {string} - The normalized URL path, or null if handle is invalid
 */
export function getPublicHandleUrl(handle) {
  const normalized = normalizeHandle(handle);
  if (!normalized) return null;
  return `/PublicHandle?handle=${normalized}`;
}