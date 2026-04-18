import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ 
        ok: false, 
        message: 'Forbidden: Admin access required' 
      }, { status: 403 });
    }

    console.log('[healDrafts] Starting draft healing process');

    // Find all drafts with bad status (ready/approved but missing assets)
    const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({
      status: { $in: ['ready', 'approved'] }
    });

    const badDrafts = allDrafts.filter(d => !d.audio_url || !d.artwork_url);

    console.log('[healDrafts] Found bad drafts', { count: badDrafts.length });

    // Reset them to needs_review
    const updates = [];
    for (const draft of badDrafts) {
      updates.push(
        base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
          status: 'needs_review',
          generation_error: 'Missing required assets. Reset to needs_review.'
        })
      );
    }

    await Promise.all(updates);

    console.log('[healDrafts] Healed drafts', { count: badDrafts.length });

    return Response.json({
      ok: true,
      healed: badDrafts.length,
      draft_ids: badDrafts.map(d => d.id)
    });

  } catch (error) {
    console.error('[healDrafts] Error', { error: error.message });
    return Response.json({
      ok: false,
      error: error.message
    }, { status: 500 });
  }
});