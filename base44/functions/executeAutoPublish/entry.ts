import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Auto-publishes ready drafts on schedule
 * Catches up if behind, idempotent
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { channel_id } = body;

    if (!channel_id) {
      return Response.json({ error: 'channel_id required' }, { status: 400 });
    }

    // Fetch the channel
    const channel = await base44.asServiceRole.entities.AiChannel.get(channel_id);
    if (!channel) {
      return Response.json({ error: 'channel not found' }, { status: 404 });
    }

    const timezone = channel.timezone || 'America/Chicago';
    const targetDaily = channel.daily_draft_count || 5;

    console.log(`[executeAutoPublish] ${channel.handle}: Starting...`);

    // Step 1: Ensure snapshot exists
    const snapshotResponse = await base44.asServiceRole.functions.invoke('ensureDailyScheduleSnapshot', {
      channel_id
    });

    if (!snapshotResponse.data?.success) {
      return Response.json({
        error: `Failed to ensure snapshot: ${snapshotResponse.data?.error || 'unknown error'}`
      }, { status: 500 });
    }

    let snapshot = snapshotResponse.data.snapshot;
    console.log(`[executeAutoPublish] ${channel.handle}: Snapshot ready, planned_times=${snapshot.planned_times?.length || 0}`);

    // Step 2: Get current time and published bytes today
    const now = new Date();
    const nowInTz = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
    const dateKeyInTz = nowInTz.toISOString().split('T')[0];

    // Fetch published bytes for today
    const publishedBytes = await base44.asServiceRole.entities.Byte.filter({
      channel_id,
      status: 'published'
    });

    const publishedToday = publishedBytes.filter(b => {
      if (!b.publishedAt) return false;
      const publishDate = new Date(b.publishedAt);
      const publishDateInTz = new Date(publishDate.toLocaleString('en-US', { timeZone: timezone }));
      const publishDateKey = publishDateInTz.toISOString().split('T')[0];
      return publishDateKey === dateKeyInTz;
    });

    console.log(`[executeAutoPublish] ${channel.handle}: Published today=${publishedToday.length}`);

    // Step 3: Fetch ready drafts
    const allDrafts = await base44.asServiceRole.entities.Draft.filter({
      channel_id
    });

    const readyDrafts = allDrafts.filter(d => d.status === 'ready');
    console.log(`[executeAutoPublish] ${channel.handle}: Ready drafts=${readyDrafts.length}`);

    let publishedCount = publishedToday.length;
    let publishCount = 0;

    // Step 4: For each planned time, try to publish if due
    if (snapshot.planned_times && snapshot.planned_times.length > 0) {
      for (const plannedTimeStr of snapshot.planned_times) {
        const plannedTime = new Date(plannedTimeStr);

        // Check if this slot is due (with 1-minute grace window)
        if (plannedTime > now) {
          console.log(`[executeAutoPublish] ${channel.handle}: Slot ${plannedTime.toISOString()} not yet due`);
          continue;
        }

        // Check if a byte was already published for this slot (within 5-minute window)
        const slotStart = new Date(plannedTime.getTime() - 5 * 60000);
        const slotEnd = new Date(plannedTime.getTime() + 5 * 60000);

        const publishedForSlot = publishedToday.some(b => {
          const pubTime = new Date(b.publishedAt);
          return pubTime >= slotStart && pubTime <= slotEnd;
        });

        if (publishedForSlot) {
          console.log(`[executeAutoPublish] ${channel.handle}: Slot ${plannedTime.toISOString()} already filled`);
          continue;
        }

        // Try to publish a ready draft
        if (readyDrafts.length === 0) {
          console.log(`[executeAutoPublish] ${channel.handle}: No ready drafts for slot ${plannedTime.toISOString()}`);
          continue;
        }

        const draftToPublish = readyDrafts.shift();
        console.log(`[executeAutoPublish] ${channel.handle}: Publishing draft ${draftToPublish.id} for slot ${plannedTime.toISOString()}`);

        try {
          // Publish the draft
          await base44.asServiceRole.functions.invoke('publishDraftNow', {
            draft_id: draftToPublish.id
          });

          publishedCount++;
          publishCount++;
          console.log(`[executeAutoPublish] ${channel.handle}: Published! (${publishCount}/${targetDaily})`);
        } catch (error) {
          console.error(`[executeAutoPublish] ${channel.handle}: Failed to publish draft ${draftToPublish.id}:`, error.message);
          // Put it back in the queue
          readyDrafts.unshift(draftToPublish);
        }

        // Stop if we've met the target
        if (publishedCount >= targetDaily) {
          console.log(`[executeAutoPublish] ${channel.handle}: Target met!`);
          break;
        }
      }
    }

    // Step 5: Update snapshot
    const newStatus = publishedCount >= targetDaily ? 'complete' : snapshot.status;
    snapshot = await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
      published_count: publishedCount,
      status: newStatus,
      last_checked_at: new Date().toISOString(),
      last_error: null
    });

    console.log(`[executeAutoPublish] ${channel.handle}: Done. Published=${publishCount}, Total=${publishedCount}, Status=${newStatus}`);

    return Response.json({
      success: true,
      channel_id,
      published_this_run: publishCount,
      total_published_today: publishedCount,
      target_daily: targetDaily,
      snapshot_status: newStatus,
      snapshot_updated: true
    });
  } catch (error) {
    console.error('[executeAutoPublish] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});