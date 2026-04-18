import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Backfill ownership fields for bytes that belong to channels
 * Sets ownerType="channel" and ownerHandle=channelHandle for all channel bytes
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin only
    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Fetch all published channel bytes that need backfill
    const allBytes = await base44.asServiceRole.entities.Byte.filter({
      published_as: 'channel',
      status: 'published'
    }, '', 10000);

    const bytesToUpdate = [];
    const alreadyCorrect = [];

    for (const byte of allBytes) {
      // Check if byte needs backfill
      const needsUpdate = (
        byte.channel_handle && 
        (byte.ownerType !== 'channel' || byte.ownerHandle !== byte.channel_handle)
      );

      if (needsUpdate) {
        bytesToUpdate.push({
          id: byte.id,
          channel_handle: byte.channel_handle,
          current_ownerType: byte.ownerType,
          current_ownerHandle: byte.ownerHandle,
        });
      } else if (byte.ownerType === 'channel' && byte.ownerHandle === byte.channel_handle) {
        alreadyCorrect.push(byte.id);
      }
    }

    // Update bytes in batches
    const updated = [];
    for (const byte of bytesToUpdate) {
      try {
        await base44.asServiceRole.entities.Byte.update(byte.id, {
          ownerType: 'channel',
          ownerHandle: byte.channel_handle,
          ownerUserId: null, // Clear user ownership
        });
        updated.push(byte.id);
      } catch (error) {
        console.error(`Failed to update byte ${byte.id}:`, error);
      }
    }

    // Log backfill action
    await base44.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'backfill_byte_ownership',
      details: {
        total_bytes: allBytes.length,
        already_correct: alreadyCorrect.length,
        updated: updated.length,
        failed: bytesToUpdate.length - updated.length,
        timestamp: new Date().toISOString(),
      },
    });

    return Response.json({
      success: true,
      total_bytes: allBytes.length,
      already_correct: alreadyCorrect.length,
      updated: updated.length,
      failed: bytesToUpdate.length - updated.length,
      sample_updates: bytesToUpdate.slice(0, 5),
    });

  } catch (error) {
    console.error('Backfill error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});