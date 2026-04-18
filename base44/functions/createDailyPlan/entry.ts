import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Creates a daily plan with 5 evenly spaced posting slots within the channel's posting window
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { channel_id, date_key } = body;

    if (!channel_id || !date_key) {
      return Response.json({ error: 'channel_id and date_key required' }, { status: 400 });
    }

    // Fetch the channel
    const channel = await base44.asServiceRole.entities.AiChannel.get(channel_id);
    if (!channel) {
      return Response.json({ error: 'channel not found' }, { status: 404 });
    }

    const targetPosts = channel.daily_draft_count || 5;
    const timezone = channel.timezone || 'America/Chicago';
    const windowStart = channel.autoScheduleWindowStart || '08:00';
    const windowEnd = channel.autoScheduleWindowEnd || '22:00';

    // Parse window times
    const [startHour, startMin] = windowStart.split(':').map(Number);
    const [endHour, endMin] = windowEnd.split(':').map(Number);

    // Create date in channel timezone using simple string parsing
    // date_key format: YYYY-MM-DD
    const [year, month, day] = date_key.split('-').map(Number);

    // Create slots spaced evenly within the window
    const slots = [];
    for (let i = 0; i < targetPosts; i++) {
      // Linear interpolation between start and end times
      const progress = targetPosts === 1 ? 0.5 : i / (targetPosts - 1);
      const totalMinutesStart = startHour * 60 + startMin;
      const totalMinutesEnd = endHour * 60 + endMin;
      const slotMinutes = Math.floor(totalMinutesStart + (totalMinutesEnd - totalMinutesStart) * progress);

      const slotHour = Math.floor(slotMinutes / 60);
      const slotMin = slotMinutes % 60;

      // Create date object in UTC (simple approach - use Intl to handle timezone later)
      const dateObj = new Date(year, month - 1, day, slotHour, slotMin, 0, 0);

      slots.push({
        slot_index: i,
        scheduled_time: dateObj.toISOString(),
        status: 'planned',
        byte_id: null,
        published_at: null
      });
    }

    // Check if plan already exists for this day
    const existing = await base44.asServiceRole.entities.ChannelDailyPlan.filter({
      channel_id,
      date_key
    });

    let plan;
    if (existing.length > 0) {
      // Update existing
      plan = existing[0];
      // Merge slots - preserve any filled/published slots
      const mergedSlots = slots.map(newSlot => {
        const existingSlot = plan.slots?.find(s => s.slot_index === newSlot.slot_index);
        if (existingSlot && existingSlot.status !== 'planned') {
          // Keep the published/filled slot
          return existingSlot;
        }
        return newSlot;
      });

      await base44.asServiceRole.entities.ChannelDailyPlan.update(plan.id, {
        slots: mergedSlots,
        status: 'active'
      });
    } else {
      // Create new
      await base44.asServiceRole.entities.ChannelDailyPlan.create({
        channel_id,
        date_key,
        target_posts: targetPosts,
        slots,
        status: 'active',
        published_count: 0,
        created_at: new Date().toISOString()
      });
    }

    return Response.json({
      success: true,
      channel_id,
      date_key,
      target_posts: targetPosts,
      slots_created: targetPosts
    });
  } catch (error) {
    console.error('[createDailyPlan] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});