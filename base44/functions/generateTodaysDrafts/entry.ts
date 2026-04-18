import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { channel_id, timezone = 'America/Chicago' } = await req.json();

    if (!channel_id) {
      return Response.json({ error: 'channel_id required' }, { status: 400 });
    }

    // Load channel
    const channel = await base44.asServiceRole.entities.AiChannel.get(channel_id);
    if (!channel) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const targetCount = channel.daily_draft_count || 5;

    // Check for existing schedule run today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const existingRuns = await base44.asServiceRole.entities.ScheduleRun.filter({
      channel_id,
      created_date: { $gte: todayStart.toISOString() },
      mode: 'generate_todays_drafts',
    });

    if (existingRuns.length > 0) {
      const latestRun = existingRuns[existingRuns.length - 1];
      return Response.json({
        ok: false,
        error: 'Schedule already exists for today',
        existing_run: latestRun,
      }, { status: 409 });
    }

    // Compute schedule window (now → 9pm today)
    const now = new Date();
    const windowEnd = new Date();
    windowEnd.setHours(21, 0, 0, 0);

    if (windowEnd <= now) {
      return Response.json({ error: 'Too late to schedule today (past 9pm)' }, { status: 400 });
    }

    // Compute publish times
    const publishTimes = computePublishScheduleTimes({
      targetCount,
      windowStart: now,
      windowEnd,
    });

    // Generate drafts
    const batchId = `batch_${Date.now()}_${channel_id.slice(0, 8)}`;
    const draftIds = [];

    for (let i = 0; i < targetCount; i++) {
      const draft = await base44.asServiceRole.entities.Draft.create({
        channelId: channel_id,
        channelHandle: channel.handle,
        status: 'queued',
        pipeline_status: 'queued',
        current_step: 'sources',
        generationMode: 'auto',
        autoPublish: false,
        generation_batch_id: batchId,
        planned_publish_at: publishTimes[i].toISOString(),
        schedule_status: 'planned',
        created_by_user_id: user.email,
        validationRelaxed: true,
      });

      draftIds.push(draft.id);
    }

    // Create ScheduleRun record
    const scheduleRun = await base44.asServiceRole.entities.ScheduleRun.create({
      channel_id,
      created_by: user.email,
      mode: 'generate_todays_drafts',
      timezone,
      window_start: now.toISOString(),
      window_end: windowEnd.toISOString(),
      count: targetCount,
      status: 'planned',
      items: draftIds.map((id, i) => ({
        draft_id: id,
        planned_publish_at: publishTimes[i].toISOString(),
        schedule_status: 'planned',
      })),
    });

    // Start pipeline for each draft
    for (const draftId of draftIds) {
      base44.asServiceRole.functions.invoke('runDraftPipeline', {
        draftId,
        mode: 'generate_only',
      }).catch((err) => {
        console.error(`Failed to start pipeline for ${draftId}:`, err);
      });
    }

    // Schedule publish jobs
    let scheduledCount = 0;
    for (let i = 0; i < draftIds.length; i++) {
      try {
        await base44.asServiceRole.functions.invoke('scheduleDraftPublish', {
          draft_id: draftIds[i],
          publish_at: publishTimes[i].toISOString(),
          schedule_run_id: scheduleRun.id,
        });

        await base44.asServiceRole.entities.Draft.update(draftIds[i], {
          schedule_status: 'scheduled',
          schedule_run_id: scheduleRun.id,
        });

        scheduledCount++;
      } catch (error) {
        console.error(`Failed to schedule draft ${draftIds[i]}:`, error);
        await base44.asServiceRole.entities.Draft.update(draftIds[i], {
          schedule_status: 'failed',
          schedule_error: error.message,
        });
      }
    }

    // Update run status
    await base44.asServiceRole.entities.ScheduleRun.update(scheduleRun.id, {
      status: scheduledCount === draftIds.length ? 'scheduled' : 'failed',
    });

    return Response.json({
      ok: true,
      schedule_run_id: scheduleRun.id,
      draft_ids: draftIds,
      scheduled_count: scheduledCount,
      items: draftIds.map((id, i) => ({
        draft_id: id,
        planned_publish_at: publishTimes[i].toISOString(),
      })),
    });
  } catch (error) {
    console.error('[generateTodaysDrafts] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});

function computePublishScheduleTimes({ targetCount, windowStart, windowEnd }) {
  const start = new Date(windowStart);
  const end = new Date(windowEnd);
  const now = new Date();
  const minFuture = new Date(now.getTime() + 2 * 60 * 1000); // now + 2min

  const totalMs = end.getTime() - start.getTime();
  const intervalMs = totalMs / (targetCount + 1); // +1 to avoid publishing exactly at end

  const times = [];
  for (let i = 1; i <= targetCount; i++) {
    let time = new Date(start.getTime() + intervalMs * i);
    
    // Ensure future
    if (time < minFuture) {
      time = minFuture;
    }

    times.push(time);
  }

  return times;
}