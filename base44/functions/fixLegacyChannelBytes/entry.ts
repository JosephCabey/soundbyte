import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Fix legacy bytes that have ai_channel_id but missing routing fields
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Find all bytes with ai_channel_id but missing channel_id
    const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', 5000);
    const bytesToFix = allBytes.filter(b => 
      b.ai_channel_id && 
      !b.channel_id
    );

    console.log(`🔍 Found ${bytesToFix.length} legacy bytes to fix`);

    let updated = 0;
    const errors = [];

    for (const byte of bytesToFix) {
      try {
        // Get the channel
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: byte.ai_channel_id });
        const channel = channels[0];

        if (!channel) {
          errors.push({ byteId: byte.id, error: 'Channel not found', ai_channel_id: byte.ai_channel_id });
          continue;
        }

        // Update with all required fields
        await base44.asServiceRole.entities.Byte.update(byte.id, {
          channel_id: channel.id,
          channel_handle: channel.handle,
          channel_name: channel.display_name,
          published_as: 'channel',
          ownerType: 'channel',
          ownerHandle: channel.handle,
          handle: channel.handle,
        });

        updated++;
        console.log(`✅ Fixed byte ${byte.id} → @${channel.handle}`);

      } catch (error) {
        errors.push({ byteId: byte.id, error: error.message });
      }
    }

    return Response.json({
      success: true,
      total_checked: allBytes.length,
      bytes_needing_fix: bytesToFix.length,
      bytes_updated: updated,
      errors: errors,
    });

  } catch (error) {
    console.error('Fix error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});