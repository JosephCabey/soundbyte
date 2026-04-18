import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const readyDrafts = await base44.asServiceRole.entities.Draft.filter({ status: 'ready' });
    let publishedCount = 0;
    const errors = [];

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    for (const draft of readyDrafts) {
      // Small delay between each publish to avoid rate limiting
      await sleep(300);
      try {
        // Skip if already published
        if (draft.publishedPostId && draft.status === 'published') {
          publishedCount++;
          continue;
        }

        // Validate required fields
        if (!draft.channelId || !draft.scriptText || !draft.title || !draft.audioUrl) {
          errors.push(`Draft ${draft.id}: missing required fields (channelId=${!!draft.channelId}, script=${!!draft.scriptText}, title=${!!draft.title}, audio=${!!draft.audioUrl})`);
          continue;
        }

        // Get channel
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channelId });
        const channel = channels?.[0];
        if (!channel) {
          errors.push(`Draft ${draft.id}: channel not found (${draft.channelId})`);
          continue;
        }

        // Mark as publishing
        await base44.asServiceRole.entities.Draft.update(draft.id, { schedule_status: 'publishing' });

        const nowIso = new Date().toISOString();
        let byteId;

        if (draft.publishedPostId) {
          await base44.asServiceRole.entities.Byte.update(draft.publishedPostId, {
            status: 'published',
            publishedAt: nowIso,
            audio_url: draft.audioUrl,
            playback_url: draft.audioUrl,
            audio_status: 'ready',
            audio_ready: true,
            cover_image_url: draft.imageUrl || null,
            channel_id: draft.channelId,
            channel_name: channel.display_name,
            channel_handle: channel.handle,
            handle: channel.handle,
            ownerType: 'channel',
            ownerHandle: channel.handle,
            hashtags: draft.hashtags || [],
            hashtags_norm: (draft.hashtags || []).map(t => t.toLowerCase().replace('#', '')),
            primary_hashtag: draft.hashtags?.[0] || null,
            hashtag_status: (draft.hashtags?.length > 0) ? 'ready' : 'not_started',
          });
          byteId = draft.publishedPostId;
        } else {
          const newByte = await base44.asServiceRole.entities.Byte.create({
            user_id: draft.created_by_user_id || user.email,
            title: draft.title,
            script_text: draft.scriptText,
            audio_url: draft.audioUrl,
            playback_url: draft.audioUrl,
            audio_status: 'ready',
            audio_ready: true,
            cover_image_url: draft.imageUrl || null,
            channel_id: draft.channelId,
            channel_name: channel.display_name,
            channel_handle: channel.handle,
            handle: channel.handle,
            ownerType: 'channel',
            ownerHandle: channel.handle,
            published_as: 'channel',
            status: 'published',
            publishedAt: nowIso,
            visibility: 'public',
            is_ai_generated: true,
            ai_channel_id: draft.channelId,
            generation_source: draft.generationMode || 'manual',
            generatedAt: draft.readyAt || nowIso,
            primary_topic: draft.primary_topic,
            topic_text: draft.topic_text,
            topic_fingerprint: draft.topic_fingerprint,
            topic_angle: draft.topic_angle,
            secondary_topics: draft.secondary_topics || [],
            generation_batch_id: draft.generation_batch_id,
            tts_voice_id: draft.tts_voice_id,
            tts_provider_used: draft.tts_provider,
            tts_voice_used: draft.tts_voice_id,
            hashtags: draft.hashtags || [],
            hashtags_norm: (draft.hashtags || []).map(t => t.toLowerCase().replace('#', '')),
            primary_hashtag: draft.hashtags?.[0] || null,
            hashtag_status: (draft.hashtags?.length > 0) ? 'ready' : 'not_started',
          });
          byteId = newByte.id;
        }

        // Update draft to published
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'published',
          pipeline_status: 'complete',
          schedule_status: 'published',
          publishedAt: nowIso,
          publishedPostId: byteId,
          channelHandle: channel.handle,
        });

        await base44.asServiceRole.entities.AiChannel.update(channel.id, { lastPublishedAt: nowIso });

        publishedCount++;
        console.log(`[publishAllReadyBytes] Published draft ${draft.id} → byte ${byteId}`);
      } catch (error) {
        errors.push(`Draft ${draft.id}: ${error.message}`);
        console.error(`[publishAllReadyBytes] Error publishing draft ${draft.id}:`, error.message);
      }
    }

    return Response.json({ ok: true, publishedCount, totalFound: readyDrafts.length, errors });
  } catch (error) {
    console.error('publishAllReadyBytes error:', error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});