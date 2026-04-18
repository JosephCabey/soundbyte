import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { channelId } = await req.json();

    if (!channelId) {
      return Response.json({ error: 'channelId required' }, { status: 400 });
    }

    const channels = await base44.entities.AiChannel.filter({ id: channelId });
    if (!channels || channels.length === 0) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const channel = channels[0];

    // If auto-generation disabled, return null
    if (!channel.auto_generate_enabled) {
      return Response.json({ nextRunAt: null, reason: 'Auto-generation disabled' });
    }

    const tz = channel.auto_generate_timezone || 'America/Chicago';
    const frequencyMinutes = channel.auto_generate_frequency_minutes || 60;
    const timeWindowsEnabled = channel.auto_generate_time_windows_enabled || false;
    const timeWindows = channel.auto_generate_time_windows || [];

    // Get current time in channel's timezone using Intl
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });

    const parts = formatter.formatToParts(now);
    const timeParts = {};
    parts.forEach(part => {
      timeParts[part.type] = part.value;
    });

    const localNow = new Date(
      `${timeParts.year}-${timeParts.month}-${timeParts.day}T${timeParts.hour}:${timeParts.minute}:${timeParts.second}`
    );

    let nextRunAt;

    if (timeWindowsEnabled && timeWindows.length > 0) {
      // Find next valid time window
      const currentHour = localNow.getHours();
      const currentMinute = localNow.getMinutes();
      const currentTimeInMinutes = currentHour * 60 + currentMinute;

      let foundWindow = null;

      // Check if we're currently in a window or find the next one
      for (const window of timeWindows) {
        const [startHour, startMinute] = window.start.split(':').map(Number);
        const [endHour, endMinute] = window.end.split(':').map(Number);
        const windowStartMins = startHour * 60 + startMinute;
        const windowEndMins = endHour * 60 + endMinute;

        if (currentTimeInMinutes >= windowStartMins && currentTimeInMinutes < windowEndMins) {
          // We're in a window, schedule for now + frequency
          foundWindow = localNow;
          break;
        }

        if (currentTimeInMinutes < windowStartMins) {
          // Found the next window today
          foundWindow = new Date(localNow);
          foundWindow.setHours(startHour, startMinute, 0, 0);
          break;
        }
      }

      if (!foundWindow) {
        // No window found today, use first window tomorrow
        foundWindow = new Date(localNow);
        foundWindow.setDate(foundWindow.getDate() + 1);
        const [startHour, startMinute] = timeWindows[0].start.split(':').map(Number);
        foundWindow.setHours(startHour, startMinute, 0, 0);
      }

      nextRunAt = new Date(foundWindow.getTime() + frequencyMinutes * 60000);
    } else {
      // Simple frequency-based scheduling
      nextRunAt = new Date(now.getTime() + frequencyMinutes * 60000);
    }

    // Convert back to UTC
    const offset = new Date() - localNow;
    nextRunAt = new Date(nextRunAt.getTime() + offset);

    return Response.json({
      nextRunAt: nextRunAt.toISOString(),
      reason: timeWindowsEnabled ? 'Next available window' : `Next run in ${frequencyMinutes} minutes`
    });
  } catch (error) {
    console.error('computeNextAutoGenRun error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});