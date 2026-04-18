import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Auth check
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const { channel_id, timezone = 'America/Chicago', slots = [] } = body;

    if (!channel_id) {
      return Response.json({ error: 'channel_id is required' }, { status: 400 });
    }

    if (!slots || slots.length === 0) {
      return Response.json({ error: 'At least one slot is required' }, { status: 400 });
    }

    console.log('[createChannelSchedule] Creating schedule', { channel_id, timezone, slot_count: slots.length });

    // Get today's date in the specified timezone
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA', { timeZone: timezone }); // YYYY-MM-DD

    // Create or update schedule record
    const existingSchedules = await base44.asServiceRole.entities.ChannelSchedule.filter({
      channel_id,
      date: todayStr,
    });

    let schedule;
    if (existingSchedules.length > 0) {
      schedule = existingSchedules[0];
      // Delete old slots for this schedule
      const oldSlots = await base44.asServiceRole.entities.ScheduleSlot.filter({
        schedule_id: schedule.id,
      });
      await Promise.all(oldSlots.map(s => base44.asServiceRole.entities.ScheduleSlot.delete(s.id)));
    } else {
      schedule = await base44.asServiceRole.entities.ChannelSchedule.create({
        channel_id,
        date: todayStr,
        timezone,
        created_by_user_id: user.email,
        status: 'active',
      });
    }

    // Create slots
    const createdSlots = [];
    for (const slot of slots) {
      const { time } = slot;
      
      // Convert local time to UTC
      const [hours, minutes] = time.split(':').map(Number);
      const localDateTime = new Date(`${todayStr}T${time}:00`);
      
      // Get UTC offset for timezone (approximation - should use proper library in production)
      const chicagoOffset = 6 * 60; // CST is UTC-6 hours in minutes
      const utcTime = new Date(localDateTime.getTime() + (chicagoOffset * 60 * 1000));

      // Format display time (12-hour)
      const period = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const run_at_local = `${displayHours}:${String(minutes).padStart(2, '0')} ${period}`;

      const slotRecord = await base44.asServiceRole.entities.ScheduleSlot.create({
        schedule_id: schedule.id,
        channel_id,
        run_at: utcTime.toISOString(),
        run_at_local,
        slot_status: 'scheduled',
      });

      createdSlots.push(slotRecord);
    }

    // Update channel's next_scheduled_run_at to the earliest future slot
    const futureSlots = createdSlots
      .filter(s => new Date(s.run_at) > now)
      .sort((a, b) => new Date(a.run_at) - new Date(b.run_at));
    
    if (futureSlots.length > 0) {
      // Next run is today
      await base44.asServiceRole.entities.AiChannel.update(channel_id, {
        next_scheduled_run_at: futureSlots[0].run_at,
      });
      console.log('[createChannelSchedule] Updated channel next_scheduled_run_at', {
        channel_id,
        next_run: futureSlots[0].run_at,
      });
    } else if (createdSlots.length > 0) {
      // All slots are in the past - calculate tomorrow's first slot
      const firstSlot = slots.sort((a, b) => a.time.localeCompare(b.time))[0];
      const [hours, minutes] = firstSlot.time.split(':').map(Number);
      
      // Get current date in Chicago timezone
      const chicagoNow = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
      
      // Calculate tomorrow in Chicago
      const tomorrowChicago = new Date(chicagoNow);
      tomorrowChicago.setDate(tomorrowChicago.getDate() + 1);
      tomorrowChicago.setHours(hours, minutes, 0, 0);
      
      // Convert to ISO string (this gives us the time in system timezone, likely UTC)
      // We need to adjust for the Chicago offset
      const chicagoOffsetMinutes = tomorrowChicago.getTimezoneOffset(); // System offset
      const chicagoToUTC = 6 * 60; // Chicago is typically UTC-6 (CST)
      
      // Create date string with explicit Chicago offset
      const tomorrowStr = tomorrowChicago.toLocaleDateString('en-CA');
      const tomorrowWithOffset = `${tomorrowStr}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00-06:00`;
      const tomorrowUtc = new Date(tomorrowWithOffset);
      
      await base44.asServiceRole.entities.AiChannel.update(channel_id, {
        next_scheduled_run_at: tomorrowUtc.toISOString(),
      });
      console.log('[createChannelSchedule] All slots past - set to tomorrow', {
        channel_id,
        next_run: tomorrowUtc.toISOString(),
        local_time: firstSlot.time,
        tomorrow_date: tomorrowStr,
      });
    }

    console.log('[createChannelSchedule] Schedule created', { 
      schedule_id: schedule.id, 
      slots_created: createdSlots.length 
    });

    return Response.json({
      ok: true,
      schedule_id: schedule.id,
      slots_created: createdSlots.length,
      slots: createdSlots.map(s => ({
        id: s.id,
        run_at: s.run_at,
        run_at_local: s.run_at_local,
      })),
    });

  } catch (error) {
    console.error('[createChannelSchedule] Error', { error: error.message, stack: error.stack });
    return Response.json({ 
      ok: false, 
      error: error.message 
    }, { status: 500 });
  }
});