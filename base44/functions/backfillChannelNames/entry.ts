import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Admin only
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }
    
    console.log('[backfillChannelNames] Starting backfill');
    
    // Get all channels
    const channels = await base44.asServiceRole.entities.AiChannel.list();
    const channelMap = {};
    channels.forEach(ch => {
      channelMap[ch.id] = ch.display_name;
    });
    
    console.log('[backfillChannelNames] Loaded channels', { count: channels.length });
    
    // Get all drafts without channel_name
    const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({}, 'created_date', 500);
    const draftsNeedingUpdate = allDrafts.filter(d => !d.channel_name && d.channel_id);
    
    console.log('[backfillChannelNames] Found drafts needing update', { count: draftsNeedingUpdate.length });
    
    let updated = 0;
    let failed = 0;
    
    for (const draft of draftsNeedingUpdate) {
      const channelName = channelMap[draft.channel_id];
      if (channelName) {
        try {
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            channel_name: channelName
          });
          updated++;
          console.log('[backfillChannelNames] Updated draft', { 
            draft_id: draft.id, 
            channel_name: channelName 
          });
        } catch (error) {
          console.error('[backfillChannelNames] Failed to update draft', { 
            draft_id: draft.id, 
            error: error.message 
          });
          failed++;
        }
      } else {
        console.warn('[backfillChannelNames] Channel not found for draft', { 
          draft_id: draft.id, 
          channel_id: draft.channel_id 
        });
        failed++;
      }
    }
    
    return Response.json({
      ok: true,
      updated,
      failed,
      total: draftsNeedingUpdate.length
    });
    
  } catch (error) {
    console.error('[backfillChannelNames] Error', error);
    return Response.json({ 
      error: error.message,
      ok: false 
    }, { status: 500 });
  }
});