import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const now = new Date();
  
  console.log('🔄 runChannelSchedules: Starting at', now.toISOString());

  try {
    // Load all enabled schedules
    const schedules = await base44.asServiceRole.entities.ChannelSchedule.filter({
      isEnabled: true,
    });

    console.log(`📋 Found ${schedules.length} enabled schedules`);

    const results = [];

    for (const schedule of schedules) {
      const scheduleId = schedule.id;
      const channelId = schedule.channelId;
      const nextRunAtUtc = schedule.nextRunAtUtc ? new Date(schedule.nextRunAtUtc) : null;

      // Structured logging
      const logContext = {
        scheduleId,
        channelId,
        dueAt: nextRunAtUtc?.toISOString() || null,
        now: now.toISOString(),
      };

      // Skip if no nextRunAtUtc or not due yet
      if (!nextRunAtUtc) {
        console.log('⏭️ Skipping schedule (no nextRunAtUtc)', logContext);
        results.push({ ...logContext, actionTaken: 'skipped_no_next_run' });
        continue;
      }

      if (nextRunAtUtc > now) {
        console.log('⏭️ Skipping schedule (not due yet)', logContext);
        results.push({ ...logContext, actionTaken: 'skipped_not_due' });
        continue;
      }

      console.log('🎯 Processing schedule', logContext);

      // Idempotency check: Skip if a recent run exists
      const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
      const recentRuns = await base44.asServiceRole.entities.ScheduleRunLog.filter({
        scheduleId,
        status: { $in: ['running', 'success'] },
      });
      
      const hasRecentRun = recentRuns.some(run => {
        const startedAt = new Date(run.startedAtUtc);
        return startedAt >= tenMinutesAgo;
      });

      if (hasRecentRun) {
        console.log('⏭️ Skipping schedule (duplicate prevention - recent run exists)', logContext);
        results.push({ ...logContext, actionTaken: 'skipped_duplicate_prevention' });
        
        // Still update nextRunAtUtc
        const nextRun = calculateNextRunTime(schedule, now);
        await base44.asServiceRole.entities.ChannelSchedule.update(scheduleId, {
          nextRunAtUtc: nextRun.toISOString(),
        });
        
        continue;
      }

      // Determine run type (test if manually triggered within 3 minutes of nextRunAtUtc)
      const timeSinceScheduled = Math.abs(now - nextRunAtUtc) / 1000; // seconds
      const runType = timeSinceScheduled <= 180 ? 'test' : 'scheduled'; // Within 3 minutes = test

      // Create ScheduleRunLog entry
      const runLog = await base44.asServiceRole.entities.ScheduleRunLog.create({
        scheduleId,
        channelId,
        runType,
        startedAtUtc: now.toISOString(),
        status: 'running',
        message: runType === 'test' ? 'Starting test run' : 'Starting scheduled run',
      });

      // Update ChannelSchedule to "running"
      await base44.asServiceRole.entities.ChannelSchedule.update(scheduleId, {
        lastRunStatus: 'running',
        lastRunAtUtc: now.toISOString(),
      });

      let success = false;
      let createdCount = 0;
      let errorMessage = null;

      try {
        // Call runDraftPipeline
        const response = await base44.asServiceRole.functions.invoke('runDraftPipeline', {
          channelId,
          runType: 'scheduled',
        });

        if (response.data?.success) {
          success = true;
          createdCount = response.data.createdDraftCount || 0;
          console.log('✅ Schedule run succeeded', { ...logContext, createdCount });
        } else {
          errorMessage = response.data?.error || 'Pipeline returned success=false';
          console.error('❌ Schedule run failed (pipeline error)', { ...logContext, error: errorMessage });
        }
      } catch (error) {
        errorMessage = error.message || String(error);
        console.error('❌ Schedule run failed (exception)', { ...logContext, error: errorMessage });
      }

      // Calculate next run time
      const nextRun = calculateNextRunTime(schedule, now);

      // Update ScheduleRunLog
      await base44.asServiceRole.entities.ScheduleRunLog.update(runLog.id, {
        finishedAtUtc: new Date().toISOString(),
        status: success ? 'success' : 'failed',
        message: success ? `Created ${createdCount} drafts` : errorMessage,
        createdDraftCount: createdCount,
      });

      // Update ChannelSchedule
      await base44.asServiceRole.entities.ChannelSchedule.update(scheduleId, {
        lastRunStatus: success ? 'success' : 'failed',
        lastRunError: success ? null : errorMessage,
        lastRunAtUtc: now.toISOString(),
        nextRunAtUtc: nextRun.toISOString(),
      });

      results.push({
        ...logContext,
        actionTaken: success ? 'success' : 'failed',
        createdCount,
        nextRunAtUtc: nextRun.toISOString(),
        error: errorMessage,
      });
    }

    console.log('✅ runChannelSchedules: Completed', { totalProcessed: results.length });

    return Response.json({
      success: true,
      processedCount: results.length,
      results,
    });
  } catch (error) {
    console.error('❌ runChannelSchedules: Fatal error', error);
    return Response.json({
      success: false,
      error: error.message,
    }, { status: 500 });
  }
});

/**
 * Calculate the next run time based on the schedule window
 */
function calculateNextRunTime(schedule, now) {
  const timezone = schedule.timezone || 'America/Chicago';
  const windowStartLocal = schedule.windowStartLocal || '09:00';
  const windowEndLocal = schedule.windowEndLocal || '17:00';

  // Parse window times
  const [startHour, startMinute] = windowStartLocal.split(':').map(Number);
  const [endHour, endMinute] = windowEndLocal.split(':').map(Number);

  // Get current time in the schedule's timezone
  const nowInTz = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
  const todayInTz = new Date(nowInTz.getFullYear(), nowInTz.getMonth(), nowInTz.getDate());

  // Create window start time for today
  const windowStartToday = new Date(todayInTz);
  windowStartToday.setHours(startHour, startMinute, 0, 0);

  // Create window end time for today
  const windowEndToday = new Date(todayInTz);
  windowEndToday.setHours(endHour, endMinute, 0, 0);

  // If we're still within today's window, schedule for the window start tomorrow
  // Otherwise, schedule for tomorrow's window start
  let nextRun;
  if (nowInTz < windowEndToday) {
    // Window hasn't ended today, but we just ran - schedule for tomorrow
    nextRun = new Date(windowStartToday);
    nextRun.setDate(nextRun.getDate() + 1);
  } else {
    // Window already passed - schedule for tomorrow
    nextRun = new Date(windowStartToday);
    nextRun.setDate(nextRun.getDate() + 1);
  }

  // Convert back to UTC
  const nextRunUtc = new Date(nextRun.toLocaleString('en-US', { timeZone: 'UTC' }));
  
  return nextRunUtc;
}