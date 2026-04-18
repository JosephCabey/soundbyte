import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Backfill channel_id for existing bytes that only have channel_handle
 * 
 * This migration ensures all bytes have the proper channel_id reference,
 * allowing channel pages to query reliably by ID instead of handle matching.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Only admins can run migrations
    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Get all channels for handle lookup
    const allChannels = await base44.asServiceRole.entities.AiChannel.list();
    const channelsByHandle = new Map();
    
    allChannels.forEach(ch => {
      const normalized = ch.handle.toLowerCase().trim().replace(/^@/, '');
      channelsByHandle.set(normalized, ch);
    });

    console.log(`📋 Loaded ${allChannels.length} channels for matching`);

    // Find all bytes missing channel_id but have channel_handle
    const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', 5000);
    const bytesToFix = allBytes.filter(b => 
      !b.channel_id && 
      b.channel_handle && 
      b.channel_handle.trim() !== ''
    );

    console.log(`🔍 Found ${bytesToFix.length} bytes needing channel_id backfill`);

    const updates = [];
    const stats = {};

    for (const byte of bytesToFix) {
      const normalized = byte.channel_handle.toLowerCase().trim().replace(/^@/, '');
      const channel = channelsByHandle.get(normalized);

      if (channel) {
        updates.push({
          byteId: byte.id,
          channelId: channel.id,
          channelHandle: byte.channel_handle,
          matchedChannel: channel.display_name,
        });

        // Track stats per channel
        if (!stats[channel.id]) {
          stats[channel.id] = {
            channel_name: channel.display_name,
            handle: channel.handle,
            bytes_updated: 0,
          };
        }
        stats[channel.id].bytes_updated++;
      } else {
        console.warn(`⚠️ No channel found for handle: ${byte.channel_handle} (byte: ${byte.id})`);
      }
    }

    console.log(`✅ Matched ${updates.length} bytes to channels`);

    // Apply updates
    let updated = 0;
    for (const { byteId, channelId } of updates) {
      await base44.asServiceRole.entities.Byte.update(byteId, { channel_id: channelId });
      updated++;
      
      if (updated % 10 === 0) {
        console.log(`📝 Updated ${updated}/${updates.length} bytes...`);
      }
    }

    return Response.json({
      success: true,
      total_bytes_checked: allBytes.length,
      bytes_needing_update: bytesToFix.length,
      bytes_updated: updated,
      channels_affected: Object.keys(stats).length,
      stats_by_channel: Object.values(stats),
      sample_updates: updates.slice(0, 5),
    });

  } catch (error) {
    console.error('❌ Backfill error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});