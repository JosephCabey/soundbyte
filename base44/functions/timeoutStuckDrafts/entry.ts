import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Find drafts that are stuck
    const allDrafts = await base44.asServiceRole.entities.Draft.list('-created_date', 10000);
    
    const now = Date.now();
    const stuckThreshold = 2 * 60 * 1000; // 2 minutes
    const maxRetries = 3;

    const stuck = allDrafts.filter(d => {
      // Check if pipeline is running but no recent activity
      if (d.pipeline_status !== 'running') return false;
      
      const lastAttempt = d.last_attempt_at ? new Date(d.last_attempt_at).getTime() : 0;
      const timeSinceLastAttempt = now - lastAttempt;
      
      return timeSinceLastAttempt > stuckThreshold;
    });

    const recovered = [];
    const failed = [];

    for (const draft of stuck) {
      const shouldGiveUp = draft.retry_count >= maxRetries;

      if (shouldGiveUp) {
        // Mark as failed
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'failed',
          pipeline_status: 'failed',
          errorMessage: `Pipeline timed out after ${maxRetries} retries`,
          lock_owner: null,
        });
        failed.push(draft.id);
      } else {
        // Release lock and retry
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          lock_owner: null,
          retry_count: (draft.retry_count || 0) + 1,
        });

        // Retry pipeline
        await base44.asServiceRole.functions.invoke('runDraftPipeline', {
          draftId: draft.id,
          mode: 'auto',
        });

        recovered.push(draft.id);
      }
    }

    return Response.json({
      success: true,
      stuck_count: stuck.length,
      recovered: recovered.length,
      failed: failed.length,
      recovered_ids: recovered,
      failed_ids: failed,
    });

  } catch (error) {
    console.error('timeoutStuckDrafts error:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});