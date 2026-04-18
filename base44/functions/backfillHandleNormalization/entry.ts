import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Backfill Migration: Normalize handles for all channels and users
 * Run once to populate handle_normalized field
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin only
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const normalizeHandle = (handle) => {
      if (!handle) return '';
      return handle
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_.-]/g, '');
    };

    // Backfill AiChannels
    const channels = await base44.asServiceRole.entities.AiChannel.list('-created_date', 1000);
    const channelUpdates = [];
    
    for (const channel of channels) {
      const normalized = normalizeHandle(channel.handle);
      if (normalized && normalized !== (channel.handle_normalized || '')) {
        channelUpdates.push({
          id: channel.id,
          normalized,
        });
      }
    }

    // Backfill UserProfiles
    const profiles = await base44.asServiceRole.entities.UserProfile.list('-created_date', 1000);
    const profileUpdates = [];
    
    for (const profile of profiles) {
      const normalized = normalizeHandle(profile.username);
      if (normalized && normalized !== (profile.handle_normalized || '')) {
        profileUpdates.push({
          id: profile.id,
          normalized,
        });
      }
    }

    // Apply updates
    let channelCount = 0;
    for (const update of channelUpdates) {
      await base44.asServiceRole.entities.AiChannel.update(update.id, {
        handle_normalized: update.normalized,
      });
      channelCount++;
    }

    let profileCount = 0;
    for (const update of profileUpdates) {
      await base44.asServiceRole.entities.UserProfile.update(update.id, {
        handle_normalized: update.normalized,
      });
      profileCount++;
    }

    return Response.json({
      success: true,
      channels_updated: channelCount,
      profiles_updated: profileCount,
      message: `Backfilled ${channelCount} channels and ${profileCount} user profiles`,
    });
  } catch (error) {
    return Response.json(
      { error: error.message },
      { status: 500 }
    );
  }
});