import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    // Check authentication
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ 
        ok: false, 
        message: 'Admin access required' 
      }, { status: 403 });
    }

    // Fetch all channels
    const channels = await base44.asServiceRole.entities.AiChannel.list();
    
    // Fetch all schedule items (limit to recent)
    const allScheduleItems = await base44.asServiceRole.entities.AiScheduleItem.filter(
      {},
      '-scheduled_for',
      500
    );

    // Calculate today's window in Chicago timezone (stored as UTC)
    const TIMEZONE = 'America/Chicago';
    
    // Get current time in Chicago
    const nowChicago = new Date().toLocaleString('en-US', { timeZone: TIMEZONE });
    const chicagoDate = new Date(nowChicago);
    
    // Start of day in Chicago (midnight)
    const startOfDayChicago = new Date(chicagoDate);
    startOfDayChicago.setHours(0, 0, 0, 0);
    
    // End of day in Chicago (23:59:59.999)
    const endOfDayChicago = new Date(chicagoDate);
    endOfDayChicago.setHours(23, 59, 59, 999);
    
    // Convert to UTC for queries
    const todayStart = new Date(startOfDayChicago.toISOString());
    const todayEnd = new Date(endOfDayChicago.toISOString());

    const channelProgress = {};

    for (const channel of channels) {
      // Filter schedule items for this channel and today
      const todayItems = allScheduleItems.filter(item => {
        if (item.channel_id !== channel.id) return false;
        const scheduledDate = new Date(item.scheduled_for);
        return scheduledDate >= todayStart && scheduledDate <= todayEnd;
      });

      const publishedToday = todayItems.filter(i => i.status === 'published').length;
      const queuedToday = todayItems.filter(i => i.status === 'queued').length;
      const failedToday = todayItems.filter(i => i.status === 'failed').length;
      const totalToday = channel.posts_per_day || 5;

      channelProgress[channel.id] = {
        publishedToday,
        totalToday,
        queuedToday,
        failedToday,
        todaySchedule: todayItems.map(item => ({
          id: item.id,
          scheduled_for: item.scheduled_for,
          status: item.status,
          error_message: item.error_message,
          byte_id: item.byte_id
        }))
      };
    }

    return Response.json({
      ok: true,
      channelProgress
    });

  } catch (error) {
    console.error('[getChannelProgress] Error:', error);
    return Response.json({
      ok: false,
      message: 'Failed to get channel progress',
      error: error.message
    }, { status: 500 });
  }
});