import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Auto-Schedule v2 Tick
 * Runs every hour. Creates and publishes drafts for channels with autoScheduleEnabled.
 * Simple, predictable, no complex state.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const now = new Date();
    
    console.log('🕐 Auto-Schedule Tick started:', now.toISOString());

    // Get all channels with auto-schedule enabled
    const allChannels = await base44.asServiceRole.entities.AiChannel.filter({ 
      active: true,
      autoScheduleEnabled: true,
    });

    console.log(`📡 Found ${allChannels.length} channels with auto-schedule enabled`);

    const results = [];

    for (const channel of allChannels) {
      try {
        const result = await processChannel(base44, channel, now);
        results.push({ channelId: channel.id, ...result });
      } catch (error) {
        console.error(`❌ Error processing channel ${channel.id}:`, error);
        results.push({ 
          channelId: channel.id, 
          error: error.message,
          skipped: true,
        });
      }
    }

    console.log('✅ Auto-Schedule Tick completed');

    return Response.json({
      success: true,
      timestamp: now.toISOString(),
      channels: results,
    });

  } catch (error) {
    console.error('❌ autoScheduleTick error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});

async function processChannel(base44, channel, now) {
  const channelTz = channel.timezone || 'America/Chicago';
  
  // 1. Check time window
  const isInWindow = checkTimeWindow(now, channel.autoScheduleWindowStart, channel.autoScheduleWindowEnd, channelTz);
  if (!isInWindow) {
    console.log(`⏸️ Channel ${channel.id} outside time window`);
    return { skipped: true, reason: 'outside_window' };
  }

  // 2. Check daily target
  const today = getTodayInTz(now, channelTz);
  const publishedToday = await countPublishedToday(base44, channel.id, today);
  const targetDaily = channel.daily_draft_count || 5;
  
  if (publishedToday >= targetDaily) {
    console.log(`✅ Channel ${channel.id} target met: ${publishedToday}/${targetDaily}`);
    return { skipped: true, reason: 'target_met', publishedToday, targetDaily };
  }

  // 3. Check in-flight drafts
  const inFlight = await countInFlightDrafts(base44, channel.id);
  const maxInFlight = channel.maxInFlightDrafts || 1;
  
  if (inFlight >= maxInFlight) {
    console.log(`⏳ Channel ${channel.id} has ${inFlight} drafts in progress`);
    return { skipped: true, reason: 'in_flight', inFlight, maxInFlight };
  }

  // 4. Check interval
  if (channel.lastAutoRunAt) {
    const lastRun = new Date(channel.lastAutoRunAt);
    const intervalMs = (channel.autoScheduleIntervalHours || 3) * 60 * 60 * 1000;
    const timeSinceLastRun = now.getTime() - lastRun.getTime();
    
    if (timeSinceLastRun < intervalMs) {
      console.log(`⏰ Channel ${channel.id} not ready yet (${Math.round(timeSinceLastRun / 60000)}m since last run)`);
      return { skipped: true, reason: 'interval_not_ready' };
    }
  }

  // 5. Check sources configured
  if (!channel.source_provider_ids?.length) {
    console.log(`⚠️ Channel ${channel.id} has no sources configured`);
    return { skipped: true, reason: 'no_sources' };
  }

  // 6. CREATE DRAFT
  console.log(`🎬 Creating draft for channel ${channel.id}`);
  
  const draft = await base44.asServiceRole.entities.Draft.create({
    channelId: channel.id,
    channelHandle: channel.handle,
    status: 'queued',
    pipeline_status: 'idle',
    current_step: 'sources',
    allowedSourceIds: channel.source_provider_ids,
    generation_log: [{
      timestamp: now.toISOString(),
      step: 'sources',
      message: 'Auto-Schedule v2: Draft created',
    }],
  });

  // 7. START PIPELINE (fire-and-forget)
  base44.asServiceRole.functions.invoke('runDraftPipeline', {
    draftId: draft.id,
    mode: 'auto',
  }).catch(err => console.error('Pipeline start error:', err));

  // 8. UPDATE CHANNEL
  await base44.asServiceRole.entities.AiChannel.update(channel.id, {
    lastAutoRunAt: now.toISOString(),
  });

  console.log(`✅ Draft ${draft.id} created for channel ${channel.id}`);

  return { 
    created: true, 
    draftId: draft.id,
    publishedToday,
    targetDaily,
  };
}

function checkTimeWindow(now, windowStart, windowEnd, timezone) {
  // Simple check: convert current time to channel timezone and check HH:mm
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  
  const currentTime = formatter.format(now); // e.g., "14:30"
  return currentTime >= windowStart && currentTime <= windowEnd;
}

function getTodayInTz(now, timezone) {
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
  
  return `${year}-${month}-${day}`;
}

async function countPublishedToday(base44, channelId, today) {
  const allDrafts = await base44.asServiceRole.entities.Draft.filter({ 
    channelId,
    status: 'published',
  });
  
  return allDrafts.filter(d => d.publishedAt?.startsWith(today)).length;
}

async function countInFlightDrafts(base44, channelId) {
  const allDrafts = await base44.asServiceRole.entities.Draft.filter({ channelId });
  
  const inProgressStatuses = ['queued', 'processing'];
  const inProgressPipelineStatuses = ['running', 'queued'];
  
  return allDrafts.filter(d => 
    inProgressStatuses.includes(d.status) || 
    inProgressPipelineStatuses.includes(d.pipeline_status)
  ).length;
}