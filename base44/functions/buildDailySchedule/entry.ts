import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Deterministic daily schedule builder
 * Generates exactly N evenly-spaced timestamps within a channel's publish window
 * Returns same output for same input every time
 */
Deno.serve(async (req) => {
  try {
    const body = await req.json();
    const { channel, date_local } = body;

    if (!channel || !date_local) {
      return Response.json({ error: 'channel and date_local required' }, { status: 400 });
    }

    // Extract configuration with defaults
    const timezone = channel.timezone || 'America/Chicago';
    const targetDaily = channel.daily_draft_count || 5;
    const windowStart = channel.autoScheduleWindowStart || '08:00';
    const windowEnd = channel.autoScheduleWindowEnd || '22:00';

    // Parse window times HH:mm
    const [startHour, startMin] = windowStart.split(':').map(Number);
    const [endHour, endMin] = windowEnd.split(':').map(Number);

    if (isNaN(startHour) || isNaN(startMin) || isNaN(endHour) || isNaN(endMin)) {
      return Response.json({ 
        error: 'Invalid window times (expected HH:mm format)' 
      }, { status: 400 });
    }

    // Parse date_local YYYY-MM-DD
    const [year, month, day] = date_local.split('-').map(Number);
    if (isNaN(year) || isNaN(month) || isNaN(day)) {
      return Response.json({ 
        error: 'Invalid date_local (expected YYYY-MM-DD format)' 
      }, { status: 400 });
    }

    // Calculate total minutes in window
    const startTotalMinutes = startHour * 60 + startMin;
    const endTotalMinutes = endHour * 60 + endMin;
    
    if (endTotalMinutes <= startTotalMinutes) {
      return Response.json({ 
        error: 'Window end must be after window start' 
      }, { status: 400 });
    }

    // Generate N evenly spaced slot times within the window
    const timestamps = [];
    for (let i = 0; i < targetDaily; i++) {
      // Linear interpolation: position this slot i/(N-1) or 0.5 if only 1 slot
      const progress = targetDaily === 1 ? 0.5 : i / (targetDaily - 1);
      const slotTotalMinutes = Math.round(
        startTotalMinutes + (endTotalMinutes - startTotalMinutes) * progress
      );

      const slotHour = Math.floor(slotTotalMinutes / 60);
      const slotMinute = slotTotalMinutes % 60;

      // Create UTC date (naive approach: construct date in local TZ, then convert)
      // We construct a date object with the local time components
      const localDate = new Date(year, month - 1, day, slotHour, slotMinute, 0, 0);
      
      // Convert to UTC using timezone offset
      // This is the key to determinism: use Intl to get offset
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });

      // Get the offset by comparing local and UTC representations
      const parts = formatter.formatToParts(localDate);
      const partsObj = Object.fromEntries(
        parts.map(p => [p.type, p.value])
      );

      // Reconstruct the date as if it were in the target timezone
      const tzYear = parseInt(partsObj.year);
      const tzMonth = parseInt(partsObj.month) - 1;
      const tzDay = parseInt(partsObj.day);
      const tzHour = parseInt(partsObj.hour);
      const tzMinute = parseInt(partsObj.minute);
      const tzSecond = parseInt(partsObj.second);

      // Calculate offset
      const tzDate = new Date(tzYear, tzMonth, tzDay, tzHour, tzMinute, tzSecond);
      const offset = localDate.getTime() - tzDate.getTime();
      
      // Apply offset to get UTC time
      const utcDate = new Date(localDate.getTime() - offset);
      
      timestamps.push(utcDate.toISOString());
    }

    return Response.json({
      success: true,
      channel_id: channel.id,
      date_local,
      timezone,
      window: `${windowStart}-${windowEnd}`,
      target_daily: targetDaily,
      timestamps,
      count: timestamps.length
    });
  } catch (error) {
    console.error('[buildDailySchedule] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});