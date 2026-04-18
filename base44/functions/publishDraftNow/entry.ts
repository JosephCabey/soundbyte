import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  let draft_id, schedule_run_id;
  try {
    const base44 = createClientFromRequest(req);
    
    const body = await req.json();
    draft_id = body.draft_id;
    schedule_run_id = body.schedule_run_id;

    if (!draft_id) {
      return Response.json({ error: 'draft_id required' }, { status: 400 });
    }

    console.log(`[publishDraftNow] publish_start { draftId: ${draft_id} }`);
    const startTime = new Date().toISOString();

    // Load draft
    const draft = await base44.asServiceRole.entities.Draft.get(draft_id);
    if (!draft) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }

    // Prevent double publish
    if (draft.publishedPostId && draft.status === 'published') {
      console.log(`[publishDraftNow] Already published: byteId=${draft.publishedPostId}`);
      return Response.json({ ok: true, byte_id: draft.publishedPostId, already_published: true });
    }

    // Validate required assets upfront
    if (!draft.channelId) {
      return Response.json({ error: 'Draft missing channelId — cannot publish' }, { status: 422 });
    }
    if (!draft.scriptText) {
      return Response.json({ error: 'Cannot publish: missing script' }, { status: 422 });
    }
    if (!draft.title) {
      return Response.json({ error: 'Cannot publish: missing title' }, { status: 422 });
    }
    if (!draft.audioUrl) {
      return Response.json({ error: 'Cannot publish: missing audio. Run Pipeline Now first.' }, { status: 422 });
    }

    // Update status
    await base44.asServiceRole.entities.Draft.update(draft_id, {
      schedule_status: 'publishing',
    });

    // Run pipeline if needed (ensure title/audio/image exist)
    if (draft.pipeline_status !== 'complete') {
      const pipelineResult = await base44.asServiceRole.functions.invoke('runDraftPipeline', {
        draftId: draft_id,
        mode: 'generate_only',
      });

      if (!pipelineResult.data?.ok) {
        throw new Error('Pipeline failed: ' + (pipelineResult.data?.error || 'Unknown'));
      }
    }

    // Publish — bypass auto-schedule checks, publish directly
    const freshDraft = await base44.asServiceRole.entities.Draft.get(draft_id);
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: freshDraft.channelId });
    const channel = channels?.[0];
    if (!channel) throw new Error('Channel not found for draft (channelId: ' + freshDraft.channelId + ')');
    console.log(`[publishDraftNow] Using channel: ${channel.handle} (${channel.id})`);

    const nowIso = new Date().toISOString();
    let byteId;

    if (freshDraft.publishedPostId) {
      // Update existing byte record to published
      await base44.asServiceRole.entities.Byte.update(freshDraft.publishedPostId, {
        status: 'published',
        publishedAt: nowIso,
        audio_url: freshDraft.audioUrl,
        playback_url: freshDraft.audioUrl,
        audio_status: 'ready',
        audio_ready: true,
        cover_image_url: freshDraft.imageUrl || freshDraft.image_url || freshDraft.coverImageUrl || null,
        channel_id: freshDraft.channelId,
        channel_name: channel.display_name,
        channel_handle: channel.handle,
        handle: channel.handle,
        ownerType: 'channel',
        ownerHandle: channel.handle,
        hashtags: freshDraft.hashtags || [],
        hashtags_norm: (freshDraft.hashtags || []).map(t => t.toLowerCase().replace('#', '')),
        primary_hashtag: freshDraft.hashtags?.[0] || null,
        hashtag_status: (freshDraft.hashtags?.length > 0) ? 'ready' : 'not_started',
      });
      byteId = freshDraft.publishedPostId;
      console.log(`[publishDraftNow] Updated existing byte: ${byteId}`);
    } else {
      const coverImageUrl = freshDraft.imageUrl || freshDraft.image_url || freshDraft.coverImageUrl || null;
      console.log('[publishDraftNow] cover_image_url resolved:', coverImageUrl);

      const newByte = await base44.asServiceRole.entities.Byte.create({
        user_id: freshDraft.created_by_user_id || 'system@soundbyte.app',
        title: freshDraft.title,
        script_text: freshDraft.scriptText,
        audio_url: freshDraft.audioUrl,
        playback_url: freshDraft.audioUrl,
        audio_status: 'ready',
        audio_ready: true,
        cover_image_url: coverImageUrl,
        channel_id: freshDraft.channelId,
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
        ai_channel_id: freshDraft.channelId,
        generation_source: freshDraft.generationMode || 'manual',
        generatedAt: freshDraft.readyAt || nowIso,
        primary_topic: freshDraft.primary_topic,
        topic_text: freshDraft.topic_text,
        topic_fingerprint: freshDraft.topic_fingerprint,
        topic_angle: freshDraft.topic_angle,
        secondary_topics: freshDraft.secondary_topics || [],
        generation_batch_id: freshDraft.generation_batch_id,
        tts_voice_id: freshDraft.tts_voice_id,
        tts_provider_used: freshDraft.tts_provider,
        tts_voice_used: freshDraft.tts_voice_id,
        hashtags: freshDraft.hashtags || [],
        hashtags_norm: (freshDraft.hashtags || []).map(t => t.toLowerCase().replace('#', '')),
        primary_hashtag: freshDraft.hashtags?.[0] || null,
        hashtag_status: (freshDraft.hashtags?.length > 0) ? 'ready' : 'not_started',
      });
      byteId = newByte.id;
      console.log(`[publishDraftNow] published_record_created { publishedByteId: ${byteId} }`);
    }

    await base44.asServiceRole.entities.AiChannel.update(channel.id, { lastPublishedAt: nowIso });
    console.log(`[publishDraftNow] draft_marked_published { draftId: ${draft_id} }`);

    // Update draft status
    await base44.asServiceRole.entities.Draft.update(draft_id, {
      status: 'published',
      pipeline_status: 'complete',
      schedule_status: 'published',
      publishedAt: nowIso,
      publishedPostId: byteId,
      channelHandle: channel.handle,
    });


    // Update run item status if schedule_run_id provided
    if (schedule_run_id) {
      try {
        const run = await base44.asServiceRole.entities.ScheduleRun.get(schedule_run_id);
        if (run) {
          const updatedItems = run.items.map(item => 
            item.draft_id === draft_id 
              ? { ...item, schedule_status: 'published' }
              : item
          );
          
          await base44.asServiceRole.entities.ScheduleRun.update(schedule_run_id, {
            items: updatedItems,
          });
        }
      } catch (err) {
        console.error('Failed to update schedule run:', err);
      }
    }

    console.log(`[publishDraftNow] publish_complete { draftId: ${draft_id}, byteId: ${byteId}, publishedAt: ${nowIso} }`);
    return Response.json({
      ok: true,
      published_byte_id: byteId,
      published_at: nowIso,
      channel_handle: channel.handle,
      channel_id: channel.id,
    });
  } catch (error) {
    console.error('[publishDraftNow] Error:', error.message);

    // Reset draft status so user can retry
    try {
      if (draft_id) {
        const base44Retry = createClientFromRequest(req);
        await base44Retry.asServiceRole.entities.Draft.update(draft_id, {
          schedule_status: 'failed',
          schedule_error: error.message,
        });
      }
    } catch (updateErr) {
      console.error('Failed to update draft error state:', updateErr);
    }

    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});