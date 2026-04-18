import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Creates a scheduled run for testing auto-generation
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { channelId, runAt, action, draftCount } = await req.json();

    if (!channelId || !runAt) {
      return Response.json({ error: 'channelId and runAt required' }, { status: 400 });
    }

    // Validate runAt is within next 24 hours
    const now = new Date();
    const runAtDate = new Date(runAt);
    const hoursUntilRun = (runAtDate.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursUntilRun < 0) {
      return Response.json({ error: 'runAt must be in the future' }, { status: 400 });
    }

    if (hoursUntilRun > 24) {
      return Response.json({ error: 'runAt must be within next 24 hours' }, { status: 400 });
    }

    // Validate draft count
    const validDraftCount = Math.min(3, Math.max(1, draftCount || 1));

    // Create scheduled run
    const scheduledRun = await base44.entities.ScheduledRun.create({
      channel_id: channelId,
      runAt,
      status: 'scheduled',
      action: action || 'generate_and_publish',
      draftCount: validDraftCount,
      createdByUserId: user.email,
    });

    console.log(`✅ Scheduled run ${scheduledRun.id} created for channel ${channelId} at ${runAt}`);

    return Response.json({
      success: true,
      scheduledRunId: scheduledRun.id,
      runAt,
    });

  } catch (error) {
    console.error('❌ createScheduledRun error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});