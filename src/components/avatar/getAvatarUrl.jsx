/**
 * Canonical Avatar URL Resolver - Single Source of Truth
 * Use EVERYWHERE to get avatar URLs for channels and users
 */

import { base44 } from '@/api/base44Client';

const DEFAULT_CHANNEL_AVATAR = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgZmlsbD0iIzJGQjZCMiIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjIwMCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIiBmaWxsPSJ3aGl0ZSIgZHk9Ii4zZW0iIHRleHQtYW5jaG9yPSJtaWRkbGUiIGRvbWluYW50LWJhc2VsaW5lPSJtaWRkbGUiPkFJPC90ZXh0Pjwvc3ZnPg==';

const DEFAULT_USER_AVATAR = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgZmlsbD0iIzYzNjZGMSIvPjx0ZXh0IHg9IjUwJSIgeT0iNTAlIiBmb250LXNpemU9IjIwMCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIiBmaWxsPSJ3aGl0ZSIgZHk9Ii4zZW0iIHRleHQtYW5jaG9yPSJtaWRkbGUiIGRvbWluYW50LWJhc2VsaW5lPSJtaWRkbGUiPlU8L3RleHQ+PC9zdmc+';

/**
 * Get canonical avatar URL for any entity (channel or user)
 * @param {string} ownerType - 'channel' or 'user'
 * @param {string} ownerId - Entity ID (channel.id or user.email)
 * @param {Object} entity - Optional: entity object with avatar_url for performance
 * @returns {Promise<string>} Avatar URL with cache-busting
 */
export async function getAvatarUrl(ownerType, ownerId, entity = null) {
  // Performance: if entity already has avatar_url, use it directly
  if (entity?.avatar_url) {
    return addCacheBusting(entity.avatar_url, entity.avatar_version || 1);
  }

  // Try to get from AvatarAsset first (canonical source)
  try {
    const assets = await base44.entities.AvatarAsset.filter({
      owner_type: ownerType,
      owner_id: ownerId,
      is_active: true,
    });

    if (assets.length > 0) {
      const asset = assets[0];
      return addCacheBusting(asset.edited_image_url, 1);
    }
  } catch (error) {
    console.warn('Failed to fetch avatar asset:', error);
  }

  // Fallback to entity's avatar_url field
  try {
    if (ownerType === 'channel') {
      const channels = await base44.entities.AiChannel.filter({ id: ownerId });
      if (channels.length > 0 && channels[0].avatar_url) {
        return addCacheBusting(channels[0].avatar_url, channels[0].avatar_version || 1);
      }
    } else if (ownerType === 'user') {
      const profiles = await base44.entities.UserProfile.filter({ user_email: ownerId });
      if (profiles.length > 0 && profiles[0].avatar_url) {
        return profiles[0].avatar_url;
      }
    }
  } catch (error) {
    console.warn('Failed to fetch entity avatar:', error);
  }

  // Final fallback to default
  return ownerType === 'channel' ? DEFAULT_CHANNEL_AVATAR : DEFAULT_USER_AVATAR;
}

/**
 * Synchronous version - use when entity object is already available
 * @param {string} ownerType - 'channel' or 'user'
 * @param {Object} entity - Entity object with avatar_url
 * @returns {string} Avatar URL with cache-busting
 */
export function getAvatarUrlSync(ownerType, entity) {
  if (!entity) {
    return ownerType === 'channel' ? DEFAULT_CHANNEL_AVATAR : DEFAULT_USER_AVATAR;
  }

  if (entity.avatar_url) {
    return addCacheBusting(entity.avatar_url, entity.avatar_version || 1);
  }

  return ownerType === 'channel' ? DEFAULT_CHANNEL_AVATAR : DEFAULT_USER_AVATAR;
}

/**
 * Add cache-busting parameter to URL
 * @param {string} url - Avatar URL
 * @param {number} version - Version number
 * @returns {string} URL with cache-busting
 */
function addCacheBusting(url, version) {
  if (!url) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${version}`;
}

/**
 * Get avatar history for an entity
 * @param {string} ownerType - 'channel' or 'user'
 * @param {string} ownerId - Entity ID
 * @returns {Promise<Array>} Array of avatar assets
 */
export async function getAvatarHistory(ownerType, ownerId) {
  try {
    const assets = await base44.entities.AvatarAsset.filter({
      owner_type: ownerType,
      owner_id: ownerId,
    }, '-created_date');
    return assets;
  } catch (error) {
    console.error('Failed to fetch avatar history:', error);
    return [];
  }
}