import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Fetch all active channels
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ active: true });

    for (const channel of channels) {
      try {
        // Get today's schedule snapshot
        const today = new Date().toISOString().split('T')[0];
        const snapshots = await base44.asServiceRole.entities.AiChannelScheduleDay.filter({
          channel_id: channel.id,
          date_local: today,
        });

        if (snapshots.length === 0) continue;

        const snapshot = snapshots[0];
        const plannedTimes = snapshot.planned_times || [];
        const now = new Date();

        // For each planned time that has passed
        for (let i = 0; i < plannedTimes.length; i++) {
          const scheduledTime = new Date(plannedTimes[i]);

          // Skip if time hasn't passed yet
          if (scheduledTime > now) continue;

          // Check if already published in this slot
          if (snapshot.published_count >= snapshot.planned_count) break;

          // Get all ready drafts for this channel
          const readyDrafts = await base44.asServiceRole.entities.Byte.filter({
            channel_id: channel.id,
            audio_status: 'ready',
            status: 'draft',
          });

          if (readyDrafts.length === 0) continue;

          // Publish the first ready draft
          const draftToPublish = readyDrafts[0];
          await base44.asServiceRole.entities.Byte.update(draftToPublish.id, {
            status: 'published',
            publishedAt: new Date().toISOString(),
          });

          // Update snapshot count
          const newPublishedCount = (snapshot.published_count || 0) + 1;
          await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
            published_count: newPublishedCount,
            status: newPublishedCount >= snapshot.planned_count ? 'complete' : 'publishing',
            last_checked_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.error(`Error processing channel ${channel.id}:`, err);
      }
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error in processScheduledRuns:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});