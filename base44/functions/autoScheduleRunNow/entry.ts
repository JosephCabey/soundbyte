import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Manual "Run Now" - Creates one draft immediately
 * Still respects: time window, daily target, in-flight limits
 * Ignores: interval timing
 */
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

    console.log(`▶️ Manual "Run Now" triggered for channel ${channelId}`);

    // Get channel
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: channelId });
    if (!channels || channels.length === 0) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const channel = channels[0];
    const now = new Date();
    const channelTz = channel.timezone || 'America/Chicago';

    // Check time window
    const isInWindow = checkTimeWindow(now, channel.autoScheduleWindowStart, channel.autoScheduleWindowEnd, channelTz);
    if (!isInWindow && channel.autoScheduleEnabled) {
      return Response.json({ 
        error: 'Outside configured time window',
        windowStart: channel.autoScheduleWindowStart,
        windowEnd: channel.autoScheduleWindowEnd,
      }, { status: 400 });
    }

    // Check daily target
    const today = getTodayInTz(now, channelTz);
    const publishedToday = await countPublishedToday(base44, channel.id, today);
    const targetDaily = channel.daily_draft_count || 5;

    if (publishedToday >= targetDaily) {
      return Response.json({ 
        error: 'Daily target already met',
        publishedToday,
        targetDaily,
      }, { status: 400 });
    }

    // Check in-flight
    const inFlight = await countInFlightDrafts(base44, channel.id);
    const maxInFlight = channel.maxInFlightDrafts || 1;

    if (inFlight >= maxInFlight) {
      return Response.json({ 
        error: 'Max in-flight drafts reached',
        inFlight,
        maxInFlight,
      }, { status: 400 });
    }

    // Check sources
    if (!channel.source_provider_ids?.length) {
      return Response.json({ 
        error: 'No sources configured for this channel',
      }, { status: 400 });
    }

    // CREATE DRAFT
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
        message: 'Manual "Run Now" triggered',
      }],
    });

    // START PIPELINE
    base44.asServiceRole.functions.invoke('runDraftPipeline', {
      draftId: draft.id,
      mode: 'manual',
    }).catch(err => console.error('Pipeline start error:', err));

    console.log(`✅ Manual draft ${draft.id} created for channel ${channel.id}`);

    return Response.json({
      success: true,
      draftId: draft.id,
      message: 'Draft created and pipeline started',
    });

  } catch (error) {
    console.error('❌ autoScheduleRunNow error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});

function checkTimeWindow(now, windowStart, windowEnd, timezone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  
  const currentTime = formatter.format(now);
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