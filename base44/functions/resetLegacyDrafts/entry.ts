import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * ONE-TIME CLEANUP: Reset all stuck legacy drafts before Auto-Schedule v2
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

    // Find ALL drafts stuck in legacy processing states
    const allDrafts = await base44.asServiceRole.entities.Draft.list('-updated_date', 5000);
    const legacyDrafts = allDrafts.filter(d => {
      const isLegacyState = ['generating', 'processing', 'queued', 'retrying', 'auto_generating'].includes(d.status) ||
                           ['running', 'queued'].includes(d.pipeline_status);
      const isOld = d.updated_date && d.updated_date < tenMinutesAgo;
      return isLegacyState && isOld;
    });

    console.log(`🔍 Found ${legacyDrafts.length} legacy drafts to reset`);

    let reset = 0;
    for (const draft of legacyDrafts) {
      await base44.asServiceRole.entities.Draft.update(draft.id, {
        status: 'failed',
        pipeline_status: 'failed',
        errorMessage: 'LEGACY_RESET - Reset during auto-schedule v2 cleanup',
        current_step: 'none',
        // Clear legacy locks
        lock_owner: null,
        lock_expires_at: null,
        pipeline_lock_owner: null,
        pipeline_lock_expires_at: null,
        generation_log: [
          ...(draft.generation_log || []),
          {
            timestamp: new Date().toISOString(),
            step: 'cleanup',
            message: 'Legacy auto-schedule cleanup: reset stuck draft',
          },
        ],
      });
      reset++;
    }

    console.log(`✅ Reset ${reset} legacy drafts`);

    return Response.json({
      success: true,
      reset,
      message: `Reset ${reset} legacy drafts. System is now in manual-only mode.`,
    });

  } catch (error) {
    console.error('resetLegacyDrafts error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});