/**
 * Auto-Schedule v2 Timing Helpers
 * Compute next run times based on channel's auto-schedule configuration
 */

/**
 * Get all today's run times for a channel in its timezone
 */
export function getTodaysRunTimes(channel) {
  if (!channel.autoScheduleEnabled) return [];
  
  const {
    autoScheduleIntervalHours = 3,
    autoScheduleWindowStart = '08:00',
    autoScheduleWindowEnd = '22:00',
    timezone = 'America/Chicago',
  } = channel;

  const now = new Date();
  
  // Get today's date in the channel's timezone
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  
  const parts = formatter.formatToParts(now);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  
  // Parse window start/end times
  const [startHour, startMin] = autoScheduleWindowStart.split(':').map(Number);
  const [endHour, endMin] = autoScheduleWindowEnd.split(':').map(Number);
  
  // Create Date objects for window boundaries in channel timezone
  const windowStart = new Date(`${year}-${month}-${day}T${autoScheduleWindowStart}:00`);
  const windowEnd = new Date(`${year}-${month}-${day}T${autoScheduleWindowEnd}:00`);
  
  // Adjust for timezone offset
  const tzOffset = getTimezoneOffset(timezone);
  const localOffset = now.getTimezoneOffset() * 60000;
  const adjustment = tzOffset - localOffset;
  
  const runTimes = [];
  let currentTime = new Date(windowStart.getTime() + adjustment);
  const endTime = new Date(windowEnd.getTime() + adjustment);
  
  // Generate all run times within the window
  while (currentTime <= endTime) {
    runTimes.push(new Date(currentTime));
    currentTime = new Date(currentTime.getTime() + autoScheduleIntervalHours * 60 * 60 * 1000);
  }
  
  return runTimes;
}

/**
 * Get the next upcoming run time for a channel
 */
export function getNextRunTime(channel) {
  if (!channel.autoScheduleEnabled) return null;
  
  const now = new Date();
  const todaysRuns = getTodaysRunTimes(channel);
  
  // Find next run today
  const nextRunToday = todaysRuns.find(runTime => runTime > now);
  
  if (nextRunToday) {
    return nextRunToday;
  }
  
  // No more runs today - return tomorrow's first run
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const {
    autoScheduleWindowStart = '08:00',
    timezone = 'America/Chicago',
  } = channel;
  
  // Get tomorrow's date in channel timezone
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  
  const parts = formatter.formatToParts(tomorrow);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  
  const tomorrowStart = new Date(`${year}-${month}-${day}T${autoScheduleWindowStart}:00`);
  
  // Adjust for timezone
  const tzOffset = getTimezoneOffset(timezone);
  const localOffset = now.getTimezoneOffset() * 60000;
  const adjustment = tzOffset - localOffset;
  
  return new Date(tomorrowStart.getTime() + adjustment);
}

/**
 * Get remaining run times for today (future only)
 */
export function getRemainingRunsToday(channel) {
  if (!channel.autoScheduleEnabled) return [];
  
  const now = new Date();
  const todaysRuns = getTodaysRunTimes(channel);
  
  return todaysRuns.filter(runTime => runTime > now);
}

/**
 * Format a run time for display (short format: "9:30 PM")
 */
export function formatRunTime(runTime) {
  if (!runTime) return '';
  
  return runTime.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).replace(/\s/g, ' '); // Ensure consistent spacing
}

/**
 * Format next run time for display
 */
export function formatNextRunTime(nextRunTime) {
  if (!nextRunTime) return null;
  
  const now = new Date();
  const diffMs = nextRunTime - now;
  const diffMinutes = Math.round(diffMs / 60000);
  
  const timeStr = nextRunTime.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  
  if (diffMinutes < 0) {
    return { time: timeStr, relative: 'now', isTomorrow: false };
  }
  
  if (diffMinutes < 60) {
    return { time: timeStr, relative: `in ${diffMinutes}m`, isTomorrow: false };
  }
  
  const diffHours = Math.floor(diffMinutes / 60);
  const isTomorrow = diffHours >= 12;
  
  if (isTomorrow) {
    return { time: timeStr, relative: 'tomorrow', isTomorrow: true };
  }
  
  return { time: timeStr, relative: `in ${diffHours}h`, isTomorrow: false };
}

/**
 * Get timezone offset in milliseconds
 */
function getTimezoneOffset(timezone) {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  
  const parts = formatter.formatToParts(now);
  const year = parts.find(p => p.type === 'year').value;
  const month = parts.find(p => p.type === 'month').value;
  const day = parts.find(p => p.type === 'day').value;
  const hour = parts.find(p => p.type === 'hour').value;
  const minute = parts.find(p => p.type === 'minute').value;
  const second = parts.find(p => p.type === 'second').value;
  
  const tzDate = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}`);
  return tzDate.getTime() - Date.UTC(year, month - 1, day, hour, minute, second);
}