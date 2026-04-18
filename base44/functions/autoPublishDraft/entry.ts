import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Auto-Publish Draft (Event-Driven)
 * Called when a draft completes generation and is ready to publish.
 * Only publishes if channel has auto-schedule enabled and daily target not met.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draftId } = await req.json();

    if (!draftId) {
      return Response.json({ error: 'draftId required' }, { status: 400 });
    }

    console.log(`🔍 Checking draft ${draftId} for auto-publish...`);

    // 1. Get draft
    const draft = await base44.asServiceRole.entities.Draft.filter({ id: draftId });
    if (!draft || draft.length === 0) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }

    const draftData = draft[0];

    // 2. Get channel
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: draftData.channelId });
    if (!channels || channels.length === 0) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const channel = channels[0];

    // 3. Check if auto-schedule enabled
    if (!channel.autoScheduleEnabled) {
      console.log(`⏸️ Auto-publish skipped: auto-schedule disabled for channel ${channel.id}`);
      return Response.json({ 
        skipped: true, 
        reason: 'auto_schedule_disabled',
      });
    }

    // 4. Check daily target
    const now = new Date();
    const channelTz = channel.timezone || 'America/Chicago';
    const today = getTodayInTz(now, channelTz);
    const publishedToday = await countPublishedToday(base44, channel.id, today);
    const targetDaily = channel.daily_draft_count || 5;

    if (publishedToday >= targetDaily) {
      console.log(`✅ Target met: ${publishedToday}/${targetDaily} for channel ${channel.id}`);
      return Response.json({ 
        skipped: true, 
        reason: 'target_met',
        publishedToday,
        targetDaily,
      });
    }

    // 5. Check time window
    const isInWindow = checkTimeWindow(now, channel.autoScheduleWindowStart, channel.autoScheduleWindowEnd, channelTz);
    if (!isInWindow) {
      console.log(`⏸️ Outside time window for channel ${channel.id}`);
      return Response.json({ 
        skipped: true, 
        reason: 'outside_window',
      });
    }

    // 6. PUBLISH NOW
    console.log(`🚀 Auto-publishing draft ${draftId} for channel ${channel.id}`);

    // Update draft status
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'publishing',
    });

    // Create/update Byte entity with hashtags
    const now = new Date().toISOString();
    
    let byteId;
    if (draftData.publishedPostId) {
      // Update existing byte
      await base44.asServiceRole.entities.Byte.update(draftData.publishedPostId, {
        status: 'published',
        publishedAt: now,
        hashtags: draftData.hashtags || [],
        hashtags_norm: draftData.hashtags ? draftData.hashtags.map(tag => tag.toLowerCase().replace('#', '')) : [],
        primary_hashtag: draftData.hashtags?.[0] || null,
        hashtag_status: draftData.hashtags?.length > 0 ? 'ready' : 'not_started',
      });
      byteId = draftData.publishedPostId;
    } else {
      // Create new byte
      const newByte = await base44.asServiceRole.entities.Byte.create({
        user_id: draftData.created_by_user_id || 'system@soundbyte.app',
        title: draftData.title,
        script_text: draftData.scriptText,
        audio_url: draftData.audioUrl,
        cover_image_url: draftData.imageUrl,
        channel_id: draftData.channelId,
        channel_name: channel.display_name,
        channel_handle: channel.handle,
        handle: channel.handle,
        ownerType: 'channel',
        ownerHandle: channel.handle,
        published_as: 'channel',
        status: 'published',
        publishedAt: now,
        is_ai_generated: true,
        ai_channel_id: draftData.channelId,
        generation_source: draftData.generationMode || 'auto-schedule',
        generatedAt: draftData.readyAt || now,
        primary_topic: draftData.primary_topic,
        topic_text: draftData.topic_text,
        topic_fingerprint: draftData.topic_fingerprint,
        topic_angle: draftData.topic_angle,
        secondary_topics: draftData.secondary_topics || [],
        generation_batch_id: draftData.generation_batch_id,
        tts_voice_id: draftData.tts_voice_id,
        tts_provider_used: draftData.tts_provider,
        tts_voice_used: draftData.tts_voice_id,
        hashtags: draftData.hashtags || [],
        hashtags_norm: draftData.hashtags ? draftData.hashtags.map(tag => tag.toLowerCase().replace('#', '')) : [],
        primary_hashtag: draftData.hashtags?.[0] || null,
        hashtag_status: draftData.hashtags?.length > 0 ? 'ready' : 'not_started',
      });
      byteId = newByte.id;
    }

    console.log(`✅ Draft ${draftId} auto-published successfully`);

    // Update draft status
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'published',
      publishedAt: now,
      publishedPostId: byteId,
    });

    // Update channel last published time
    await base44.asServiceRole.entities.AiChannel.update(channel.id, {
      lastPublishedAt: now,
    });

    return Response.json({
      ok: true,
      success: true,
      draftId,
      byte_id: byteId,
      byteId: byteId,
      publishedAt: now,
    });

  } catch (error) {
    console.error('❌ autoPublishDraft error:', error);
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