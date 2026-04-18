import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * ONE-TIME MIGRATION: Unify Channel Avatar URLs
 * Sets canonical avatar_url for all existing channels
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Admin only
    const user = await base44.auth.me();
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Fetch all channels
    const channels = await base44.asServiceRole.entities.AiChannel.list();
    
    const results = {
      total: channels.length,
      updated: 0,
      skipped: 0,
      errors: []
    };

    for (const channel of channels) {
      try {
        let needsUpdate = false;
        let avatarUrl = channel.avatar_url;
        let avatarSource = channel.avatar_source || 'default';

        // If no avatar_url, generate a default
        if (!avatarUrl) {
          // Generate placeholder avatar using DiceBear API (consistent, free, no rate limits)
          const seed = channel.handle || channel.display_name || channel.id;
          avatarUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(seed)}&backgroundColor=2BB3BB`;
          avatarSource = 'default';
          needsUpdate = true;
        }

        // Set avatar_version if not set
        const avatarVersion = channel.avatar_version || 1;

        // Set avatar_locked (default true for AI channels)
        const avatarLocked = channel.avatar_locked !== undefined ? channel.avatar_locked : true;

        if (needsUpdate || !channel.avatar_version || channel.avatar_locked === undefined) {
          await base44.asServiceRole.entities.AiChannel.update(channel.id, {
            avatar_url: avatarUrl,
            avatar_source: avatarSource,
            avatar_version: avatarVersion,
            avatar_locked: avatarLocked
          });
          results.updated++;
        } else {
          results.skipped++;
        }
      } catch (error) {
        results.errors.push({
          channel: channel.handle,
          error: error.message
        });
      }
    }

    return Response.json({
      ok: true,
      message: 'Channel avatar migration complete',
      results
    });

  } catch (error) {
    console.error('Migration error:', error);
    return Response.json({ 
      ok: false, 
      error: error.message 
    }, { status: 500 });
  }
});