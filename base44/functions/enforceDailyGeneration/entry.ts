import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Enforces daily generation guarantee
 * Ensures enough drafts are ready to meet daily target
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

    const targetDaily = channel.daily_draft_count || 5;
    const timezone = channel.timezone || 'America/Chicago';

    console.log(`[enforceDailyGeneration] ${channel.handle}: Starting...`);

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
    const dateLocal = snapshot.date_local;

    console.log(`[enforceDailyGeneration] ${channel.handle}: Snapshot ready for ${dateLocal}`);

    // Step 2: Count published bytes today in channel timezone
    const now = new Date();
    const todayInTz = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
    const dateKeyInTz = todayInTz.toISOString().split('T')[0];

    // Fetch all published bytes for this channel
    const publishedBytes = await base44.asServiceRole.entities.Byte.filter({
      channel_id,
      status: 'published'
    });

    // Count those published today in channel timezone
    const publishedToday = publishedBytes.filter(b => {
      if (!b.publishedAt) return false;
      const publishDate = new Date(b.publishedAt);
      const publishDateInTz = new Date(publishDate.toLocaleString('en-US', { timeZone: timezone }));
      const publishDateKey = publishDateInTz.toISOString().split('T')[0];
      return publishDateKey === dateKeyInTz;
    }).length;

    const missing = Math.max(0, targetDaily - publishedToday);

    console.log(`[enforceDailyGeneration] ${channel.handle}: Published=${publishedToday}, Target=${targetDaily}, Missing=${missing}`);

    // Step 3: If missing > 0, generate drafts
    if (missing > 0) {
      if (!channel.source_provider_ids?.length) {
        console.warn(`[enforceDailyGeneration] ${channel.handle}: Cannot generate - no sources configured`);
        await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
          status: 'blocked',
          last_error: 'No source providers configured',
          last_checked_at: new Date().toISOString()
        });
        return Response.json({
          success: false,
          channel_id,
          published_today: publishedToday,
          missing,
          error: 'No source providers configured'
        });
      }

      console.log(`[enforceDailyGeneration] ${channel.handle}: Generating ${missing} drafts...`);

      try {
        // Call generateTodaysDrafts to create drafts
        const genResponse = await base44.asServiceRole.functions.invoke('generateTodaysDrafts', {
          channel_id
        });

        if (!genResponse.data?.ok) {
          throw new Error(genResponse.data?.error || 'Generation failed');
        }

        const draftCount = genResponse.data.created_count || 0;
        console.log(`[enforceDailyGeneration] ${channel.handle}: Generated ${draftCount} drafts`);

        // Count ready drafts
        const allDrafts = await base44.asServiceRole.entities.Draft.filter({
          channel_id
        });

        const readyDrafts = allDrafts.filter(d => d.status === 'ready').length;
        const readyCount = Math.min(readyDrafts, missing);

        console.log(`[enforceDailyGeneration] ${channel.handle}: Ready drafts=${readyCount}`);

        // Update snapshot
        snapshot = await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
          ready_count: readyCount,
          status: readyCount >= missing ? 'ready' : 'generating',
          last_checked_at: new Date().toISOString(),
          last_error: null
        });

        console.log(`[enforceDailyGeneration] ${channel.handle}: Snapshot updated, status=${snapshot.status}`);

        return Response.json({
          success: true,
          channel_id,
          published_today: publishedToday,
          missing,
          generated_count: draftCount,
          ready_count: readyCount,
          snapshot_status: snapshot.status
        });
      } catch (error) {
        console.error(`[enforceDailyGeneration] ${channel.handle}: Generation error:`, error.message);
        await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
          status: 'blocked',
          last_error: error.message,
          last_checked_at: new Date().toISOString()
        });
        return Response.json({
          success: false,
          channel_id,
          published_today: publishedToday,
          missing,
          error: error.message
        });
      }
    } else {
      // missing == 0: all done
      console.log(`[enforceDailyGeneration] ${channel.handle}: Guarantee met!`);
      snapshot = await base44.asServiceRole.entities.AiChannelScheduleDay.update(snapshot.id, {
        status: 'complete',
        last_checked_at: new Date().toISOString(),
        last_error: null
      });

      return Response.json({
        success: true,
        channel_id,
        published_today: publishedToday,
        missing: 0,
        snapshot_status: 'complete'
      });
    }
  } catch (error) {
    console.error('[enforceDailyGeneration] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});