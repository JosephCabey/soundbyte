/**
 * SoundByte Timezone Utilities
 * 
 * All timestamps are stored in UTC in the database.
 * All UI displays and scheduling use America/Chicago timezone.
 */

export const TIMEZONE = 'America/Chicago';
export const TIMEZONE_ABBR = 'CT'; // Central Time (handles CST/CDT automatically)

/**
 * Get current time in Chicago timezone
 */
export function nowInChicago() {
  return new Date().toLocaleString('en-US', { timeZone: TIMEZONE });
}

/**
 * Get current UTC timestamp (for database storage)
 */
export function nowUTC() {
  return new Date().toISOString();
}

/**
 * Convert UTC timestamp to Chicago local time
 * @param {string|Date} utcTimestamp - UTC timestamp
 * @returns {Date} - Date object in Chicago timezone
 */
export function utcToChicago(utcTimestamp) {
  if (!utcTimestamp) return null;
  const date = new Date(utcTimestamp);
  return new Date(date.toLocaleString('en-US', { timeZone: TIMEZONE }));
}

/**
 * Convert Chicago local time to UTC
 * @param {Date|string} chicagoTime - Local Chicago time
 * @returns {string} - ISO UTC timestamp
 */
export function chicagoToUTC(chicagoTime) {
  if (!chicagoTime) return null;
  const date = new Date(chicagoTime);
  return date.toISOString();
}

/**
 * Format UTC timestamp for display in Chicago timezone
 * @param {string|Date} utcTimestamp - UTC timestamp
 * @param {string} format - 'full' | 'date' | 'time' | 'datetime'
 * @returns {string} - Formatted string with CT suffix
 */
export function formatChicagoTime(utcTimestamp, format = 'datetime') {
  if (!utcTimestamp) return 'Never';
  
  const date = new Date(utcTimestamp);
  
  const options = {
    timeZone: TIMEZONE,
  };
  
  switch (format) {
    case 'full':
      return date.toLocaleString('en-US', {
        ...options,
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }) + ` ${TIMEZONE_ABBR}`;
      
    case 'date':
      return date.toLocaleDateString('en-US', {
        ...options,
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
      
    case 'time':
      return date.toLocaleTimeString('en-US', {
        ...options,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }) + ` ${TIMEZONE_ABBR}`;
      
    case 'datetime':
    default:
      const dateStr = date.toLocaleDateString('en-US', {
        ...options,
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
      const timeStr = date.toLocaleTimeString('en-US', {
        ...options,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
      return `${dateStr} • ${timeStr} ${TIMEZONE_ABBR}`;
  }
}

/**
 * Get today's date boundaries in Chicago timezone (returned as UTC)
 * @returns {{ start: string, end: string }} - UTC ISO timestamps
 */
export function getTodayBoundariesChicago() {
  // Get current time in Chicago
  const nowChicago = new Date().toLocaleString('en-US', { timeZone: TIMEZONE });
  const chicagoDate = new Date(nowChicago);
  
  // Start of day in Chicago (midnight)
  const startOfDayChicago = new Date(chicagoDate);
  startOfDayChicago.setHours(0, 0, 0, 0);
  
  // End of day in Chicago (23:59:59.999)
  const endOfDayChicago = new Date(chicagoDate);
  endOfDayChicago.setHours(23, 59, 59, 999);
  
  // Convert to UTC for storage/queries
  return {
    start: chicagoToUTC(startOfDayChicago),
    end: chicagoToUTC(endOfDayChicago)
  };
}

/**
 * Format relative time (e.g., "2 hours ago") with Chicago timezone context
 */
export function formatRelativeTime(utcTimestamp) {
  if (!utcTimestamp) return 'Never';
  
  const now = new Date();
  const then = new Date(utcTimestamp);
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  
  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  
  // For older dates, show formatted date
  return formatChicagoTime(utcTimestamp, 'date');
}

/**
 * Get timezone diagnostics for debugging
 */
export function getTimezoneDiagnostics() {
  const now = new Date();
  const utcNow = now.toISOString();
  const chicagoNow = now.toLocaleString('en-US', { 
    timeZone: TIMEZONE,
    dateStyle: 'full',
    timeStyle: 'long'
  });
  
  // Test with a DST transition date (March - spring forward)
  const marchDate = new Date('2026-03-08T12:00:00Z');
  const marchChicago = marchDate.toLocaleString('en-US', {
    timeZone: TIMEZONE,
    dateStyle: 'full',
    timeStyle: 'long'
  });
  
  // Test with a DST transition date (November - fall back)
  const novemberDate = new Date('2026-11-01T12:00:00Z');
  const novemberChicago = novemberDate.toLocaleString('en-US', {
    timeZone: TIMEZONE,
    dateStyle: 'full',
    timeStyle: 'long'
  });
  
  return {
    serverNowUTC: utcNow,
    chicagoNow: chicagoNow,
    dstTests: {
      march: {
        utc: marchDate.toISOString(),
        chicago: marchChicago
      },
      november: {
        utc: novemberDate.toISOString(),
        chicago: novemberChicago
      }
    }
  };
}