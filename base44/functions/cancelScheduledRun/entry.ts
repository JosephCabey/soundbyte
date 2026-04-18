import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Cancels a scheduled run (only if status is 'scheduled')
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { runId } = await req.json();

    if (!runId) {
      return Response.json({ error: 'runId required' }, { status: 400 });
    }

    // Get scheduled run
    const runs = await base44.entities.ScheduledRun.filter({ id: runId });
    if (!runs || runs.length === 0) {
      return Response.json({ error: 'Scheduled run not found' }, { status: 404 });
    }

    const run = runs[0];

    // Only allow cancelling if status is 'scheduled'
    if (run.status !== 'scheduled') {
      return Response.json({ 
        error: `Cannot cancel run with status: ${run.status}`,
      }, { status: 400 });
    }

    // Update status
    await base44.entities.ScheduledRun.update(runId, {
      status: 'cancelled',
    });

    console.log(`✅ Scheduled run ${runId} cancelled`);

    return Response.json({
      success: true,
      runId,
    });

  } catch (error) {
    console.error('❌ cancelScheduledRun error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});