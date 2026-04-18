import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Require founder/admin role
    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Forbidden: Admin/Founder access required' }, { status: 403 });
    }

    const { dryRun = true, softDelete = true } = await req.json();

    console.log(`🧹 [adminCleanupCrossPostedHumanBytes] Starting cleanup for user: ${user.email}, dryRun: ${dryRun}`);

    // Step 1: Get "my channels" - channels I own/created
    const allChannels = await base44.asServiceRole.entities.AiChannel.list();
    const myChannels = allChannels.filter(ch => ch.created_by === user.email);
    const myChannelIds = myChannels.map(ch => ch.id);

    console.log(`📋 Found ${myChannelIds.length} channels owned by ${user.email}`);

    // Step 2: Find bytes authored by me
    const allBytes = await base44.asServiceRole.entities.Byte.list();
    const myAuthoredBytes = allBytes.filter(byte => {
      // Match by created_by_user_id or user_id as fallback
      return byte.created_by_user_id === user.email || byte.user_id === user.email;
    });

    console.log(`📝 Found ${myAuthoredBytes.length} bytes authored by ${user.email}`);

    // Step 3: Filter to bytes NOT on my channels
    const crossPostedBytes = myAuthoredBytes.filter(byte => {
      // Exclude bytes without channel_id (user-posted, not channel-posted)
      if (!byte.channel_id) return false;
      
      // Include only if channel_id is NOT in my channels
      return !myChannelIds.includes(byte.channel_id);
    });

    console.log(`🎯 Found ${crossPostedBytes.length} cross-posted bytes (my content on other channels)`);

    // Group by channel for reporting
    const byChannel = {};
    for (const byte of crossPostedBytes) {
      if (!byChannel[byte.channel_id]) {
        const channel = allChannels.find(ch => ch.id === byte.channel_id);
        byChannel[byte.channel_id] = {
          channel_id: byte.channel_id,
          channel_handle: channel?.handle || 'unknown',
          channel_name: channel?.display_name || 'Unknown Channel',
          count: 0,
          bytes: []
        };
      }
      byChannel[byte.channel_id].count++;
      byChannel[byte.channel_id].bytes.push({
        id: byte.id,
        title: byte.title,
        status: byte.status,
        created_at: byte.created_date || byte.createdAt,
        published_as: byte.published_as,
      });
    }

    // Dry run: return report
    if (dryRun) {
      const sample = crossPostedBytes.slice(0, 25).map(b => ({
        byteId: b.id,
        title: b.title,
        channel_id: b.channel_id,
        channel_handle: allChannels.find(ch => ch.id === b.channel_id)?.handle || 'unknown',
        status: b.status,
        created_at: b.created_date || b.createdAt,
      }));

      return Response.json({
        ok: true,
        dryRun: true,
        myChannels: myChannels.map(ch => ({
          id: ch.id,
          handle: ch.handle,
          display_name: ch.display_name,
        })),
        totalMatched: crossPostedBytes.length,
        channelsImpacted: Object.keys(byChannel).length,
        byChannel: Object.values(byChannel).map(({ bytes, ...rest }) => ({
          ...rest,
          sampleBytes: bytes.slice(0, 5)
        })),
        sample25: sample,
      });
    }

    // Actual deletion or soft delete
    const results = {
      totalDeleted: 0,
      failures: [],
      deletedByteIds: []
    };

    for (const byte of crossPostedBytes) {
      try {
        if (softDelete) {
          console.log(`🗑️ Soft-deleting byte ${byte.id} (${byte.title})`);
          // Soft delete: mark as deleted but keep data
          await base44.asServiceRole.entities.Byte.update(byte.id, {
            deleted_at: new Date().toISOString(),
            status: 'archived'
          });
        } else {
          console.log(`🗑️ Hard-deleting byte ${byte.id} (${byte.title})`);
          // Hard delete: remove completely with cascade
          await base44.asServiceRole.entities.Byte.delete(byte.id);
          
          const likes = await base44.asServiceRole.entities.Like.filter({ byte_id: byte.id });
          await Promise.all(likes.map(like => base44.asServiceRole.entities.Like.delete(like.id)));
          
          const comments = await base44.asServiceRole.entities.Comment.filter({ byte_id: byte.id });
          await Promise.all(comments.map(comment => base44.asServiceRole.entities.Comment.delete(comment.id)));
          
          const plays = await base44.asServiceRole.entities.Play.filter({ byte_id: byte.id });
          await Promise.all(plays.map(play => base44.asServiceRole.entities.Play.delete(play.id)));
          
          const shares = await base44.asServiceRole.entities.Share.filter({ byte_id: byte.id });
          await Promise.all(shares.map(share => base44.asServiceRole.entities.Share.delete(share.id)));
        }

        results.totalDeleted++;
        results.deletedByteIds.push(byte.id);
      } catch (error) {
        console.error(`❌ Failed to delete byte ${byte.id}:`, error);
        results.failures.push({
          byteId: byte.id,
          title: byte.title,
          error: error.message
        });
      }
    }

    console.log(`✅ Cleanup complete: ${results.totalDeleted} deleted, ${results.failures.length} failures`);

    return Response.json({
      ok: true,
      dryRun: false,
      softDelete: softDelete,
      totalDeleted: results.totalDeleted,
      deletedByteIds: results.deletedByteIds,
      failures: results.failures,
    });
  } catch (error) {
    console.error('Error in adminCleanupCrossPostedHumanBytes:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});