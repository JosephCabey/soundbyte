import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Clear drafts stuck in generating/publishing states
 * Runs automatically to prevent phantom "in progress" indicators
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

    // Find stuck drafts (processing states for >10 minutes)
    const allDrafts = await base44.asServiceRole.entities.Draft.list('-updated_date', 5000);
    const stuckDrafts = allDrafts.filter(d => {
      const isProcessingState = ['processing', 'queued'].includes(d.status) || 
                               d.pipeline_status === 'running';
      const isOld = d.updated_date && d.updated_date < tenMinutesAgo;
      return isProcessingState && isOld;
    });

    console.log(`🔍 Found ${stuckDrafts.length} stuck drafts to clear`);

    let cleared = 0;
    for (const draft of stuckDrafts) {
      await base44.asServiceRole.entities.Draft.update(draft.id, {
        status: 'failed',
        pipeline_status: 'failed',
        errorMessage: 'TIMEOUT_STUCK_STATE - Processing took longer than 10 minutes',
        generation_log: [
          ...(draft.generation_log || []),
          {
            timestamp: new Date().toISOString(),
            step: 'cleanup',
            message: 'Auto-failed: stuck in processing for >10 minutes',
          },
        ],
      });
      cleared++;
    }

    console.log(`✅ Cleared ${cleared} stuck drafts`);

    return Response.json({
      success: true,
      cleared,
      message: `Cleared ${cleared} stuck drafts`,
    });

  } catch (error) {
    console.error('clearStuckDrafts error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});