import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { channelId, confirm, force } = await req.json();

    if (confirm !== true) {
      return Response.json({ 
        ok: false, 
        error: 'CONFIRMATION_REQUIRED',
        message: 'Must pass confirm: true to delete drafts'
      }, { status: 400 });
    }

    // Build query filter
    const filter = {};
    if (channelId) {
      filter.channelId = channelId;
    }

    // Always include ALL non-published statuses
    const statusesToDelete = ['queued', 'processing', 'review', 'ready', 'scheduled', 'failed'];

    // Fetch all matching drafts
    const allDrafts = await base44.asServiceRole.entities.Draft.filter(filter);
    
    // Filter by status
    const draftsToDelete = allDrafts.filter(d => statusesToDelete.includes(d.status));

    if (draftsToDelete.length === 0) {
      return Response.json({
        ok: true,
        deleted: 0,
        scope: channelId ? 'channel' : 'all',
        message: 'No drafts to delete'
      });
    }

    // Delete in batches of 25
    const batchSize = 25;
    let deletedCount = 0;
    const failures = [];

    for (let i = 0; i < draftsToDelete.length; i += batchSize) {
      const batch = draftsToDelete.slice(i, i + batchSize);
      
      await Promise.all(
        batch.map(async (draft) => {
          try {
            await base44.asServiceRole.entities.Draft.delete(draft.id);
            deletedCount++;
          } catch (error) {
            failures.push({ id: draft.id, error: error.message });
          }
        })
      );
    }

    // Log the action
    await base44.asServiceRole.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'delete_all_drafts',
      target_user_id: null,
      details: {
        scope: channelId ? 'channel' : 'all',
        channel_id: channelId || null,
        deleted_count: deletedCount,
        failures_count: failures.length,
        include_processing: true,
      },
    });

    return Response.json({
      ok: true,
      deleted: deletedCount,
      scope: channelId ? 'channel' : 'all',
      message: `✅ All drafts (including processing) were deleted.`,
      failures: failures.length > 0 ? failures : undefined,
    });

  } catch (error) {
    console.error('deleteAllDrafts error:', error);
    return Response.json({ 
      ok: false,
      error: error.message 
    }, { status: 500 });
  }
});