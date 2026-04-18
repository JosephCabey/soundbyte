import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Admin only
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }
    
    const { action } = await req.json(); // 'delete' or 'list'
    
    console.log('[cleanupOrphanedDrafts] Starting cleanup', { action });
    
    // Get all active channels
    const channels = await base44.asServiceRole.entities.AiChannel.list();
    const validChannelIds = new Set(channels.map(ch => ch.id));
    
    console.log('[cleanupOrphanedDrafts] Valid channels', { count: validChannelIds.size, ids: Array.from(validChannelIds) });
    
    // Get all drafts (excluding published/deleted)
    const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({
      status: { $nin: ['published', 'deleted'] }
    }, 'created_date', 500);
    
    // Find orphaned drafts
    const orphanedDrafts = allDrafts.filter(draft => !validChannelIds.has(draft.channel_id));
    
    console.log('[cleanupOrphanedDrafts] Found orphaned drafts', { 
      count: orphanedDrafts.length,
      channelIds: [...new Set(orphanedDrafts.map(d => d.channel_id))]
    });
    
    if (action === 'delete') {
      let deleted = 0;
      for (const draft of orphanedDrafts) {
        try {
          await base44.asServiceRole.entities.AiByteDraft.delete(draft.id);
          deleted++;
        } catch (error) {
          console.error('[cleanupOrphanedDrafts] Failed to delete', { draft_id: draft.id, error: error.message });
        }
      }
      
      return Response.json({
        ok: true,
        action: 'deleted',
        deleted,
        total: orphanedDrafts.length
      });
    } else {
      // List only
      return Response.json({
        ok: true,
        action: 'list',
        orphanedDrafts: orphanedDrafts.map(d => ({
          id: d.id,
          channel_id: d.channel_id,
          channel_name: d.channel_name,
          title: d.title,
          status: d.status,
          created_date: d.created_date
        })),
        count: orphanedDrafts.length
      });
    }
    
  } catch (error) {
    console.error('[cleanupOrphanedDrafts] Error', error);
    return Response.json({ 
      error: error.message,
      ok: false 
    }, { status: 500 });
  }
});