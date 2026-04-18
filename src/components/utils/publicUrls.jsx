/**
 * Public URL Builder - Single Source of Truth
 * All public-facing links MUST use these helpers
 */

const PUBLIC_BASE_URL = 'https://soundbyte.cloud';

/**
 * Get the canonical public base URL
 * @returns {string} Always returns PUBLIC_BASE_URL in production
 */
export function getPublicBaseUrl() {
  // Validate PUBLIC_BASE_URL
  if (PUBLIC_BASE_URL) {
    const trimmed = PUBLIC_BASE_URL.trim().replace(/\/$/, '');
    if (!trimmed.startsWith('https://')) {
      console.error('❌ PUBLIC_BASE_URL must start with https://');
      return 'https://soundbyte.cloud';
    }
    return trimmed;
  }
  
  // Dev fallback only
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  
  return 'https://soundbyte.cloud';
}

/**
 * Normalize handle (CANONICAL - use everywhere)
 * Replaces spaces with underscores, removes special chars, lowercases
 * @param {string} handle 
 * @returns {string}
 */
export function normalizeHandle(handle) {
  if (!handle) return '';
  return handle
    .trim()
    .replace(/^@/, '') // Remove leading @
    .toLowerCase()
    .replace(/\s+/g, '_') // Spaces to underscores
    .replace(/[^a-z0-9_.-]/g, ''); // Keep only safe chars
}

/**
 * Sanitize handle for URL usage (deprecated - use normalizeHandle)
 * @param {string} handle 
 * @returns {string}
 */
function sanitizeHandle(handle) {
  return normalizeHandle(handle);
}

/**
 * Normalize and validate custom URL
 * @param {string} url 
 * @returns {string|null}
 */
function normalizeCustomUrl(url) {
  if (!url) return null;
  
  const trimmed = url.trim();
  
  // Security: reject non-http(s) schemes
  if (trimmed.match(/^(javascript|data|vbscript):/i)) {
    console.error('❌ Invalid URL scheme');
    return null;
  }
  
  // Ensure https://
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return `https://${trimmed}`;
  }
  
  // Force https (optional - remove if you want to allow http)
  if (trimmed.startsWith('http://')) {
    return trimmed.replace('http://', 'https://');
  }
  
  return trimmed;
}

/**
 * Universal public URL getter with override support
 * @param {string} entityType - 'channel' or 'user'
 * @param {Object} entity - Entity with handle and override fields
 * @returns {string} Effective public URL
 */
export function getPublicUrl(entityType, entity) {
  if (!entity) {
    console.error('❌ No entity provided to getPublicUrl');
    return getPublicBaseUrl();
  }
  
  // Check for custom override
  if (entity.public_url_mode === 'custom' && entity.public_url_override) {
    const normalized = normalizeCustomUrl(entity.public_url_override);
    if (normalized) {
      return normalized;
    }
    // Fall through to auto if invalid
  }
  
  // Auto mode: generate from handle
  const base = getPublicBaseUrl();
  const handle = entityType === 'channel' ? entity.handle : (entity.username || entity.handle);
  
  if (!handle) {
    console.warn('⚠️ No handle available for entity', entity);
    return base;
  }
  
  const sanitized = sanitizeHandle(handle);
  
  if (entityType === 'channel') {
    return `${base}/@${sanitized}`;
  } else if (entityType === 'user') {
    return `${base}/u/@${sanitized}`;
  }
  
  return base;
}

/**
 * Build public channel URL (with override support)
 * Canonical format: https://soundbyte.cloud/u/@{handle}
 * @param {Object|string} channelOrHandle - Channel object or handle string
 * @returns {string} Full public URL
 */
export function publicChannelUrl(channelOrHandle) {
  // If it's an object, use the universal getter (supports overrides)
  if (typeof channelOrHandle === 'object' && channelOrHandle !== null) {
    // Check for custom override first
    if (channelOrHandle.public_url_mode === 'custom' && channelOrHandle.public_url_override) {
      const normalized = normalizeCustomUrl(channelOrHandle.public_url_override);
      if (normalized) {
        return normalized;
      }
    }

    // Auto mode: generate canonical URL /u/@handle
    const base = getPublicBaseUrl();
    const handle = channelOrHandle.handle || channelOrHandle.username || '';
    if (handle) {
      const sanitized = sanitizeHandle(handle);
      return `${base}/u/@${sanitized}`;
    }
  }

  // If it's a string handle, build auto URL
  const base = getPublicBaseUrl();
  if (typeof channelOrHandle === 'string' && channelOrHandle.length > 0) {
    const handle = channelOrHandle.startsWith('@') ? channelOrHandle.slice(1) : channelOrHandle;
    const sanitized = sanitizeHandle(handle);
    return `${base}/u/@${sanitized}`;
  }

  console.error('❌ Invalid channel for URL generation:', channelOrHandle);
  return base;
}

/**
 * Build public byte URL
 * @param {Object|string} byteOrPublicId - Byte object or public_id string
 * @returns {string} Full public URL
 */
export function publicByteUrl(byteOrPublicId) {
  const base = getPublicBaseUrl();
  
  // If it's an object with channel handle and public_id (preferred)
  if (typeof byteOrPublicId === 'object' && byteOrPublicId?.channel_handle && byteOrPublicId?.public_id) {
    return `${base}/@${byteOrPublicId.channel_handle}/bytes/${byteOrPublicId.public_id}`;
  }
  
  // If it's an object with public_id only
  if (typeof byteOrPublicId === 'object' && byteOrPublicId?.public_id) {
    return `${base}/byte/${byteOrPublicId.public_id}`;
  }
  
  // If it's a string public_id
  if (typeof byteOrPublicId === 'string' && byteOrPublicId.length > 0) {
    return `${base}/byte/${byteOrPublicId}`;
  }
  
  // Fallback to byte ID
  if (typeof byteOrPublicId === 'object' && byteOrPublicId?.id) {
    return `${base}/byte/${byteOrPublicId.id}`;
  }
  
  console.error('❌ Invalid byte for URL generation:', byteOrPublicId);
  return base;
}

/**
 * Resolve public user identifier (email, handle, @handle) to user and clean handle
 * @param {string} input - Email, handle, or @handle
 * @param {Object} base44 - Base44 SDK instance
 * @returns {Promise<{user: Object|null, cleanHandle: string|null}>}
 */
export async function resolvePublicUserIdentifier(input, base44) {
  if (!input) return { user: null, cleanHandle: null };
  
  const inputNormalized = decodeURIComponent(input).trim();
  const withoutAt = inputNormalized.startsWith('@') ? inputNormalized.slice(1) : inputNormalized;
  const lower = withoutAt.toLowerCase();
  
  try {
    // A) If contains @, treat as email
    if (lower.includes('@')) {
      const profiles = await base44.entities.UserProfile.list('-created_date', 1000);
      const profile = profiles.find(p => p.user_email?.toLowerCase() === lower);
      
      if (profile) {
        const cleanHandle = (profile.username || lower.split('@')[0]).replace('@', '').toLowerCase();
        return { user: profile, cleanHandle };
      }
      return { user: null, cleanHandle: null };
    }
    
    // B) Else treat as handle
    const profiles = await base44.entities.UserProfile.list('-created_date', 1000);
    const profile = profiles.find(p => {
      const profileHandle = (p.username || '').toLowerCase().replace('@', '');
      return profileHandle === lower;
    });
    
    if (profile) {
      const cleanHandle = (profile.username || lower).replace('@', '').toLowerCase();
      return { user: profile, cleanHandle };
    }
    
    return { user: null, cleanHandle: null };
  } catch (error) {
    console.error('❌ Error resolving user identifier:', error);
    return { user: null, cleanHandle: null };
  }
}

/**
 * Build public profile URL (with override support)
 * @param {Object|string} userOrUsername - User/profile object or username string
 * @returns {string} Full public URL
 */
export function publicProfileUrl(userOrUsername) {
  // If it's an object, use the universal getter (supports overrides)
  if (typeof userOrUsername === 'object' && userOrUsername !== null) {
    // Check for override first
    if (userOrUsername.public_url_mode === 'custom' && userOrUsername.public_url_override) {
      const normalized = normalizeCustomUrl(userOrUsername.public_url_override);
      if (normalized) return normalized;
    }

    // Auto mode: build from handle/username
    const base = getPublicBaseUrl();
    const handle = userOrUsername.username || userOrUsername.handle;
    if (handle) {
      const normalized = normalizeHandle(handle);
      return `${base}/PublicHandle?handle=${normalized}`;
    }
  }

  // If it's a string username, build auto URL
  const base = getPublicBaseUrl();
  if (typeof userOrUsername === 'string' && userOrUsername.length > 0) {
    const normalized = normalizeHandle(userOrUsername);
    return `${base}/PublicHandle?handle=${normalized}`;
  }

  console.error('❌ Invalid user for URL generation:', userOrUsername);
  return base;
}

/**
 * CANONICAL: Build public handle URL - single source of truth
 * Use this for ALL public profile links (users AND channels)
 * Route: /PublicHandle?handle={handle}
 * Works for both users and channels
 * @param {string} handle - Username/handle (with or without @)
 * @returns {string} Canonical public URL: https://soundbyte.cloud/PublicHandle?handle=
 */
export function publicHandleUrl(handle) {
  if (!handle || typeof handle !== 'string') {
    console.error('❌ Invalid handle for URL generation:', handle);
    return getPublicBaseUrl();
  }

  const base = getPublicBaseUrl();
  const normalized = normalizeHandle(handle);
  
  return `${base}/PublicHandle?handle=${normalized}`;
}

/**
 * CANONICAL: Get public handle path (without base URL)
 * @param {string} handle - Username/handle (with or without @)
 * @returns {string} Path: /PublicHandle?handle=
 */
export function publicHandlePath(handle) {
  if (!handle || typeof handle !== 'string') {
    console.error('❌ Invalid handle for path generation:', handle);
    return '/';
  }

  const normalized = normalizeHandle(handle);
  return `/PublicHandle?handle=${normalized}`;
}

/**
 * Legacy alias for backwards compatibility
 */
export function getPublicHandleUrl(handle) {
  return publicHandleUrl(handle);
}

/**
 * CANONICAL: Resolve public URL for any entity (channel or user)
 * Single source of truth for URL resolution
 * @param {Object} entity - Channel or User entity with handle and URL fields
 * @returns {string|null} Resolved public URL or null if unavailable
 */
export function resolvePublicUrl(entity) {
  if (!entity) return null;
  
  // CUSTOM mode: use override URL
  if (entity.public_url_mode === 'custom' && entity.public_url_override) {
    const normalized = normalizeCustomUrl(entity.public_url_override);
    if (normalized) return normalized;
  }
  
  // AUTO mode: generate from handle
  if (entity.handle) {
    const base = getPublicBaseUrl();
    const normalized = normalizeHandle(entity.handle);
    return `${base}/PublicHandle?handle=${normalized}`;
  }
  
  // Fallback: check if entity already has a computed public_url
  if (entity.public_url) {
    return entity.public_url;
  }
  
  return null;
}

/**
 * Validate that a URL is using the correct public base
 * @param {string} url 
 * @returns {boolean}
 */
export function isValidPublicUrl(url) {
  const base = getPublicBaseUrl();
  return url.startsWith(base);
}

/**
 * Convert any existing URL to use the canonical public base
 * @param {string} url 
 * @returns {string}
 */
export function normalizePublicUrl(url) {
  if (!url) return getPublicBaseUrl();
  
  // If already valid, return as-is
  if (isValidPublicUrl(url)) return url;
  
  // Extract path from any URL
  try {
    const parsed = new URL(url);
    return `${getPublicBaseUrl()}${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    // If not a valid URL, assume it's a path
    const path = url.startsWith('/') ? url : `/${url}`;
    return `${getPublicBaseUrl()}${path}`;
  }
}