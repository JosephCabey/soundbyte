/**
 * Resolve channel avatar URL with proper fallbacks
 * Single source of truth for channel avatars across the app
 */
export function resolveChannelAvatar(channel) {
  if (!channel) return null;
  
  // Priority order:
  // 1. avatar_url (new standardized field)
  // 2. avatarUrl (camelCase variant)
  // 3. profileImageUrl (legacy)
  // 4. null (caller should show default icon)
  
  return channel.avatar_url || channel.avatarUrl || channel.profileImageUrl || null;
}