import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Ensures today's schedule snapshot exists for a channel
 * Creates AiChannelScheduleDay row if missing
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

    // Get today's date in channel timezone
    const now = new Date();
    const timezone = channel.timezone || 'America/Chicago';
    const todayInTz = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
    const dateLocal = todayInTz.toISOString().split('T')[0]; // YYYY-MM-DD

    console.log(`[ensureDailyScheduleSnapshot] ${channel.handle}: date_local=${dateLocal}`);

    // Check if snapshot exists
    const existing = await base44.asServiceRole.entities.AiChannelScheduleDay.filter({
      channel_id,
      date_local: dateLocal
    });

    if (existing.length > 0) {
      console.log(`[ensureDailyScheduleSnapshot] ${channel.handle}: Snapshot already exists`);
      return Response.json({
        success: true,
        snapshot: existing[0],
        created: false
      });
    }

    // Build daily schedule
    console.log(`[ensureDailyScheduleSnapshot] ${channel.handle}: Building schedule...`);
    const scheduleResponse = await base44.asServiceRole.functions.invoke('buildDailySchedule', {
      channel,
      date_local: dateLocal
    });

    if (!scheduleResponse.data?.success) {
      return Response.json({
        error: `Failed to build schedule: ${scheduleResponse.data?.error || 'unknown error'}`
      }, { status: 500 });
    }

    const { timestamps } = scheduleResponse.data;

    // Create snapshot
    const snapshot = await base44.asServiceRole.entities.AiChannelScheduleDay.create({
      channel_id,
      date_local: dateLocal,
      timezone,
      planned_count: channel.daily_draft_count || 5,
      published_count: 0,
      ready_count: 0,
      status: 'planned',
      planned_times: timestamps,
      last_checked_at: new Date().toISOString(),
      last_error: null
    });

    console.log(`[ensureDailyScheduleSnapshot] ${channel.handle}: Snapshot created with ${timestamps.length} slots`);

    return Response.json({
      success: true,
      snapshot,
      created: true
    });
  } catch (error) {
    console.error('[ensureDailyScheduleSnapshot] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});