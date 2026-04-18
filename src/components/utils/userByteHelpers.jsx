/**
 * User Byte Count/Query Helpers
 * Single source of truth for counting and fetching user bytes
 */

/**
 * Query user's published public bytes (excludes channel bytes, drafts, deleted, etc.)
 * This is the CANONICAL definition of "user bytes" across the app.
 */
export async function getUserPublishedBytes(base44, userId) {
  if (!userId) return [];
  
  // Fetch by new standardized ownership field (ownerType='user', ownerUserId=userId)
  const newBytes = await base44.entities.Byte.filter({
    ownerType: 'user',
    ownerUserId: userId,
    status: 'published',
    visibility: 'public',
    is_test: false,
    deleted_at: null,
  }, '-publishedAt', 500);
  
  // Fetch by legacy field (user_id) for backward compatibility
  const legacyBytes = await base44.entities.Byte.filter({
    user_id: userId,
    status: 'published',
    visibility: 'public',
    is_test: false,
    deleted_at: null,
  }, '-publishedAt', 500);
  
  // Merge and deduplicate by ID, excluding channel-owned bytes
  const mergedMap = new Map();
  [...newBytes, ...legacyBytes].forEach(b => {
    // Strictly exclude ANY byte with channel associations
    const isChannelByte = (
      b.ownerType === 'channel' ||
      b.published_as === 'channel' ||
      b.channel_id !== null && b.channel_id !== undefined ||
      b.ai_channel_id !== null && b.ai_channel_id !== undefined ||
      b.channel_handle !== null && b.channel_handle !== undefined ||
      b.deleted_at !== null && b.deleted_at !== undefined
    );
    
    if (!isChannelByte) {
      mergedMap.set(b.id, b);
    }
  });
  
  return Array.from(mergedMap.values());
}

/**
 * Get count of user's published public bytes
 */
export async function getUserPublishedByteCount(base44, userId) {
  const bytes = await getUserPublishedBytes(base44, userId);
  return bytes.length;
}