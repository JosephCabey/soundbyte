import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    const body = await req.json().catch(() => ({}));
    const { channelId } = body;

    console.log('[createTodaysSchedule] Starting', { channelId });

    // Get target channels
    let channels;
    if (channelId) {
      channels = await base44.asServiceRole.entities.AiChannel.filter({ id: channelId });
    } else {
      channels = await base44.asServiceRole.entities.AiChannel.filter({ 
        is_enabled: true,
        auto_schedule_enabled: true 
      });
    }

    if (!channels || channels.length === 0) {
      return Response.json({
        ok: true,
        message: 'No channels to schedule',
        channelsProcessed: 0,
        itemsCreated: 0
      });
    }

    console.log('[createTodaysSchedule] Processing channels', { count: channels.length });

    let totalItemsCreated = 0;
    const results = [];

    for (const channel of channels) {
      try {
        // Use America/Chicago timezone for all calculations
        const TIMEZONE = 'America/Chicago';
        
        // Get current time in Chicago
        const nowChicago = new Date(new Date().toLocaleString('en-US', { timeZone: TIMEZONE }));
        const nowUTC = new Date();
        
        // Create today's date in Chicago timezone
        const todayChicagoStr = nowChicago.toLocaleDateString('en-CA', { timeZone: TIMEZONE }); // YYYY-MM-DD format
        
        // Get schedule window
        const windowStart = channel.schedule_window_start || '08:00';
        const windowEnd = channel.schedule_window_end || '20:00';
        const postsPerDay = channel.posts_per_day || 5;

        // Parse times and create Date objects in Chicago time
        const [startHour, startMin] = windowStart.split(':').map(Number);
        const [endHour, endMin] = windowEnd.split(':').map(Number);

        // Create window start/end in UTC by using toLocaleString with Chicago timezone
        const windowStartChicago = new Date(`${todayChicagoStr}T${windowStart}:00`);
        const windowEndChicago = new Date(`${todayChicagoStr}T${windowEnd}:00`);
        
        // Convert Chicago times to UTC for storage
        const chicagoOffset = -6 * 60 * 60 * 1000; // CST is UTC-6 (adjust for DST if needed)
        const windowStartUTC = new Date(windowStartChicago.getTime() - chicagoOffset);
        const windowEndUTC = new Date(windowEndChicago.getTime() - chicagoOffset);

        // Only schedule future times (compare in UTC)
        const scheduleFrom = windowStartUTC > nowUTC ? windowStartUTC : nowUTC;

        if (scheduleFrom >= windowEndUTC) {
          console.log('[createTodaysSchedule] Window passed for channel', { 
            handle: channel.handle,
            nowUTC: nowUTC.toISOString(),
            windowEndUTC: windowEndUTC.toISOString(),
          });
          results.push({ 
            channel_id: channel.id, 
            handle: channel.handle, 
            created: 0, 
            skipped: 'window passed' 
          });
          continue;
        }

        // Calculate evenly spaced times
        const windowMs = windowEndUTC - scheduleFrom;
        const intervalMs = windowMs / postsPerDay;

        let itemsCreated = 0;

        for (let i = 0; i < postsPerDay; i++) {
          const baseTime = new Date(scheduleFrom.getTime() + (intervalMs * i));
          
          // Add small random jitter (±5 minutes to avoid exact duplicates)
          const jitterMs = (Math.random() - 0.5) * 10 * 60 * 1000; // ±5 min
          const scheduledTime = new Date(baseTime.getTime() + jitterMs);

          // Skip if in the past
          if (scheduledTime < nowUTC) {
            continue;
          }

          // Round to nearest minute for cleaner times
          scheduledTime.setSeconds(0, 0);

          // Check if already exists (check for items within ±2 minutes to avoid near-duplicates)
          const timeWindow = 2 * 60 * 1000; // 2 minutes
          const existing = await base44.asServiceRole.entities.AiScheduleItem.filter({
            channel_id: channel.id,
          });
          
          const isDuplicate = existing.some(item => {
            const itemTime = new Date(item.scheduled_for).getTime();
            const diff = Math.abs(itemTime - scheduledTime.getTime());
            return diff < timeWindow;
          });

          if (!isDuplicate) {
            await base44.asServiceRole.entities.AiScheduleItem.create({
              channel_id: channel.id,
              scheduled_for: scheduledTime.toISOString(),
              status: 'queued'
            });
            itemsCreated++;
            totalItemsCreated++;
          }
        }

        // Update channel next_run_at
        const nextQueued = await base44.asServiceRole.entities.AiScheduleItem.filter(
          { channel_id: channel.id, status: 'queued' },
          'scheduled_for',
          1
        );

        if (nextQueued.length > 0) {
          await base44.asServiceRole.entities.AiChannel.update(channel.id, {
            next_scheduled_run_at: nextQueued[0].scheduled_for
          });
        }

        results.push({ 
          channel_id: channel.id, 
          handle: channel.handle, 
          created: itemsCreated 
        });

        console.log('[createTodaysSchedule] Created items', { 
          channel: channel.handle, 
          count: itemsCreated 
        });

      } catch (channelError) {
        console.error('[createTodaysSchedule] Channel error', { 
          channel: channel.handle, 
          error: channelError.message 
        });
        results.push({ 
          channel_id: channel.id, 
          handle: channel.handle, 
          error: channelError.message 
        });
      }
    }

    console.log('[createTodaysSchedule] Complete', { totalItemsCreated });

    return Response.json({
      ok: true,
      code: 'OK',
      message: `Created ${totalItemsCreated} schedule items`,
      channelsProcessed: channels.length,
      itemsCreated: totalItemsCreated,
      results
    });

  } catch (error) {
    console.error('[createTodaysSchedule] Error', { 
      error: error.message, 
      stack: error.stack 
    });
    
    return Response.json({
      ok: false,
      code: 'INTERNAL_ERROR',
      message: error.message
    }, { status: 500 });
  }
});