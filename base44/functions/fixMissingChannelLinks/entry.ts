import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Get all drafts and channels
    const allDrafts = await base44.asServiceRole.entities.Draft.list('-created_date', 10000);
    const allChannels = await base44.asServiceRole.entities.AiChannel.list('-created_date');

    // Build channel lookup by handle
    const channelByHandle = {};
    allChannels.forEach(channel => {
      if (channel.handle) {
        channelByHandle[channel.handle.toLowerCase()] = channel;
      }
    });

    let repaired = 0;
    let markedMissing = 0;
    let alreadyValid = 0;

    for (const draft of allDrafts) {
      // Check if channelId is missing or invalid
      const hasValidChannel = draft.channelId && allChannels.some(c => c.id === draft.channelId);

      if (hasValidChannel) {
        alreadyValid++;
        continue;
      }

      // Try to repair using channelHandle
      if (draft.channelHandle) {
        const matchedChannel = channelByHandle[draft.channelHandle.toLowerCase()];
        
        if (matchedChannel) {
          // Repair the draft
          await base44.asServiceRole.entities.Draft.update(draft.id, {
            channelId: matchedChannel.id,
            errorMessage: null, // Clear any previous error
          });
          repaired++;
          console.log(`✅ Repaired draft ${draft.id}: matched handle "${draft.channelHandle}" to channel ${matchedChannel.id}`);
        } else {
          // No match found, mark as missing
          await base44.asServiceRole.entities.Draft.update(draft.id, {
            errorMessage: 'Missing channelId',
          });
          markedMissing++;
          console.log(`⚠️ Could not match draft ${draft.id} with handle "${draft.channelHandle}"`);
        }
      } else {
        // No channelHandle to work with, mark as missing
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          errorMessage: 'Missing channelId',
        });
        markedMissing++;
        console.log(`⚠️ Draft ${draft.id} has no channelHandle to match`);
      }
    }

    // Log audit entry
    await base44.asServiceRole.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'fix_missing_channel_links',
      details: {
        total_drafts: allDrafts.length,
        repaired,
        marked_missing: markedMissing,
        already_valid: alreadyValid,
      },
    });

    return Response.json({
      success: true,
      total_drafts: allDrafts.length,
      repaired,
      marked_missing: markedMissing,
      already_valid: alreadyValid,
      message: `Repaired ${repaired} drafts, marked ${markedMissing} as missing, ${alreadyValid} already valid`,
    });

  } catch (error) {
    console.error('fixMissingChannelLinks error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});