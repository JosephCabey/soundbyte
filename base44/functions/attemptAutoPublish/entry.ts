import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// System user for automated publishing (when no human user is available)
const SYSTEM_USER_ID = 'system@soundbyte.app';

/**
 * Attempts to auto-publish a draft if conditions are met
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draftId, reason = 'unknown' } = await req.json();

    if (!draftId) {
      return Response.json({ error: 'draftId required' }, { status: 400 });
    }

    console.log(`📤 attemptAutoPublish: ${draftId} (reason: ${reason})`);

    // Load draft
    const draft = await base44.asServiceRole.entities.Draft.get(draftId);
    if (!draft) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }

    // Check status
    if (!['ready', 'ready_to_publish'].includes(draft.status)) {
      console.log(`⏭️ Draft ${draftId} not ready (status: ${draft.status})`);
      return Response.json({ 
        ok: false, 
        reason: 'not_ready',
        current_status: draft.status,
      });
    }

    // Check autoPublish flag
    if (!draft.autoPublish) {
      console.log(`⏭️ Draft ${draftId} does not have autoPublish enabled`);
      return Response.json({ 
        ok: false, 
        reason: 'auto_publish_disabled',
      });
    }

    // Load channel
    if (!draft.channelId) {
      console.error(`❌ Draft ${draftId} missing channelId`);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'failed',
        errorMessage: 'Missing channelId - cannot publish',
      });
      return Response.json({ 
        error: 'Missing channelId',
      }, { status: 400 });
    }

    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
    if (!channel) {
      console.error(`❌ Channel ${draft.channelId} not found`);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'failed',
        errorMessage: 'Channel not found',
      });
      return Response.json({ 
        error: 'Channel not found',
      }, { status: 404 });
    }

    // Check channel is active
    if (!channel.active) {
      console.warn(`⚠️ Channel ${channel.id} is inactive`);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'failed',
        errorMessage: 'Channel is inactive',
      });
      return Response.json({ 
        error: 'Channel is inactive',
      }, { status: 400 });
    }

    console.log(`✅ Publishing draft ${draftId} to channel ${channel.display_name}`);

    // Determine publisher user ID with fallback chain
    const publisherUserId = draft.created_by_user_id || SYSTEM_USER_ID;
    
    console.log(`📝 Publishing as user: ${publisherUserId} (mode: ${draft.generationMode})`);

    // Set status to publishing
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'publishing',
    });

    try {
      // Create Byte with proper ownership attribution
      const byte = await base44.asServiceRole.entities.Byte.create({
        user_id: publisherUserId,  // REQUIRED: Always populated via fallback chain
        created_by_user_id: publisherUserId,
        published_as: 'channel',
        ownerType: 'channel',
        ownerHandle: draft.channelHandle || channel.handle,
        channel_id: draft.channelId,
        channel_name: channel.display_name,
        channel_handle: draft.channelHandle || channel.handle,
        handle: draft.channelHandle || channel.handle,
        title: draft.title,
        script_text: draft.scriptText,
        audio_url: draft.audioUrl,
        cover_image_url: draft.imageUrl,
        status: 'published',
        is_ai_generated: true,
        ai_channel_id: draft.channelId,
        generation_source: draft.generationMode || 'auto-schedule',
        generatedAt: new Date().toISOString(),
        publishedAt: new Date().toISOString(),
        source_refs: draft.sourceArticles?.map(s => ({
          title: s.title,
          url: s.url,
          publisher: s.sourceName || s.sourceId,
        })) || [],
      });

      console.log(`✅ Byte ${byte.id} created from draft ${draftId}`);

      // Generate correct public URL for channel
      const normalizedHandle = (draft.channelHandle || channel.handle).toLowerCase().trim().replace(/^@/, '');
      const publicUrl = `/PublicHandle?handle=${normalizedHandle}`;

      // Update draft
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'published',
        publishedPostId: byte.id,
        publishedAt: new Date().toISOString(),
        publishedUrl: publicUrl,
      });

      // Update ScheduledRun if exists
      if (draft.scheduledRunId) {
        const runs = await base44.asServiceRole.entities.ScheduledRun.filter({ 
          id: draft.scheduledRunId 
        });
        
        if (runs && runs.length > 0) {
          const run = runs[0];
          await base44.asServiceRole.entities.ScheduledRun.update(run.id, {
            status: 'completed',
            resultByteIds: [...(run.resultByteIds || []), byte.id],
          });
          console.log(`✅ ScheduledRun ${run.id} marked completed`);
        }
      }

      return Response.json({
        ok: true,
        byteId: byte.id,
        draftId,
        publishedAt: byte.publishedAt,
      });

    } catch (publishError) {
      console.error(`❌ Publish failed for draft ${draftId}:`, publishError);

      // Mark draft as failed
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'failed',
        errorMessage: `Publish failed: ${publishError.message}`,
      });

      // Mark ScheduledRun as failed
      if (draft.scheduledRunId) {
        await base44.asServiceRole.entities.ScheduledRun.update(draft.scheduledRunId, {
          status: 'failed',
          errorMessage: `Publish failed: ${publishError.message}`,
        }).catch(err => console.error('Failed to update ScheduledRun:', err));
      }

      return Response.json({
        error: publishError.message,
      }, { status: 500 });
    }

  } catch (error) {
    console.error('❌ attemptAutoPublish error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack,
    }, { status: 500 });
  }
});