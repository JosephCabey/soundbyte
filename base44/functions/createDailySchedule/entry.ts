import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    let channelId = null;
    try {
      const body = await req.json();
      channelId = body?.channelId;
    } catch {
      // No body - run for all channels (scheduled task mode)
    }

    // If called with channelId, verify admin access
    if (channelId) {
      const user = await base44.auth.me();
      if (!user || user.role !== 'admin') {
        return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
      }
    }

    // Get channels to process
    let channels = [];
    if (channelId) {
      const channelResult = await base44.asServiceRole.entities.AiChannel.filter({ id: channelId });
      if (!channelResult[0]) {
        return Response.json({ error: 'Channel not found' }, { status: 404 });
      }
      channels = channelResult;
    } else {
      // Get all channels with auto-schedule enabled
      channels = await base44.asServiceRole.entities.AiChannel.filter({
        is_enabled: true,
        auto_schedule_enabled: true
      });
    }

    const allCreatedPosts = [];
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    for (const channel of channels) {
      const postsPerDay = channel.posts_per_day || 5;

      // Default schedule times or use custom
      const defaultTimes = ['08:00', '11:00', '14:00', '17:00', '20:00'];
      const scheduleTimes = channel.schedule_times?.slice(0, postsPerDay) || defaultTimes.slice(0, postsPerDay);

      for (const timeStr of scheduleTimes) {
        const scheduledTime = new Date(`${year}-${month}-${day}T${timeStr}:00`);

        // For past times today, schedule for tomorrow instead
        if (scheduledTime < today) {
          const tomorrow = new Date(today);
          tomorrow.setDate(tomorrow.getDate() + 1);
          const tomorrowYear = tomorrow.getFullYear();
          const tomorrowMonth = String(tomorrow.getMonth() + 1).padStart(2, '0');
          const tomorrowDay = String(tomorrow.getDate()).padStart(2, '0');
          scheduledTime.setTime(new Date(`${tomorrowYear}-${tomorrowMonth}-${tomorrowDay}T${timeStr}:00`).getTime());
        }

        // Check if already scheduled
        const existing = await base44.asServiceRole.entities.ScheduledPost.filter({
          channel_id: channel.id,
          scheduled_time: scheduledTime.toISOString()
        });

        if (existing.length > 0) continue;

        // Create scheduled post
        const post = await base44.asServiceRole.entities.ScheduledPost.create({
          channel_id: channel.id,
          scheduled_time: scheduledTime.toISOString(),
          status: 'pending'
        });

        allCreatedPosts.push({ ...post, channel_handle: channel.handle });
      }
    }

    return Response.json({
      success: true,
      channels_processed: channels.length,
      posts_created: allCreatedPosts.length,
      posts: allCreatedPosts.map(p => ({
        channel: p.channel_handle,
        scheduled_time: p.scheduled_time
      }))
    });

  } catch (error) {
    console.error('createDailySchedule error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});