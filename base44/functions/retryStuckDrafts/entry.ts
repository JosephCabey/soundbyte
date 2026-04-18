import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const now = Date.now();
    const stuckThreshold = 2 * 60 * 1000; // 2 minutes
    const allDrafts = await base44.asServiceRole.entities.Draft.list('-created_date', 10000);

    // Find stuck drafts
    const stuck = allDrafts.filter(d => {
      if (d.pipeline_status !== 'queued' && d.pipeline_status !== 'running') return false;

      const lastAttempt = d.last_attempt_at ? new Date(d.last_attempt_at).getTime() : 0;
      const timeSinceAttempt = now - lastAttempt;

      const lockExpired = d.pipeline_lock_expires_at && new Date(d.pipeline_lock_expires_at).getTime() < now;

      return timeSinceAttempt > stuckThreshold || lockExpired;
    });

    const retried = [];
    const gaveUp = [];

    for (const draft of stuck) {
      const retryCount = draft.retry_count || 0;
      const maxRetries = draft.max_retries || 3;

      if (retryCount >= maxRetries) {
        // Mark as failed
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          pipeline_status: 'failed',
          errorMessage: `Pipeline stuck after ${maxRetries} retries`,
          pipeline_lock_owner: null,
          pipeline_lock_expires_at: null,
        });
        gaveUp.push(draft.id);
      } else {
        // Release lock and retry
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          pipeline_lock_owner: null,
          pipeline_lock_expires_at: null,
        });

        // Invoke pipeline
        await base44.asServiceRole.functions.invoke('runDraftPipeline', {
          draftId: draft.id,
          mode: 'worker',
        });

        retried.push(draft.id);
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      stuck_count: stuck.length,
      retried: retried.length,
      gave_up: gaveUp.length,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('retryStuckDrafts error:', error);
    return new Response(JSON.stringify({ ok: false, error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});