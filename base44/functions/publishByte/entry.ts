import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  let draft_id = null;
  
  try {
    const body = await req.json();
    draft_id = body.draft_id;

    console.log('[publishByte] Starting atomic publish', { draft_id });

    // 1. VALIDATION - Input
    if (!draft_id) {
      return Response.json({ ok: false, code: 'INVALID_INPUT', message: 'draft_id is required' }, { status: 400 });
    }

    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ ok: false, code: 'UNAUTHORIZED', message: 'Authentication required' }, { status: 401 });
    }

    const drafts = await base44.asServiceRole.entities.AiByteDraft.filter({ id: draft_id });
    if (!drafts || drafts.length === 0) {
      return Response.json({ ok: false, code: 'NOT_FOUND', message: 'Draft not found' }, { status: 404 });
    }
    const draft = drafts[0];

    console.log('[publishByte] Draft loaded', { 
      id: draft.id, 
      title: draft.title, 
      status: draft.status,
      published_byte_id: draft.published_byte_id,
      publishedFeedId: draft.publishedFeedId
    });

    // 2. IDEMPOTENCY - Check if already published
    if (draft.status === 'published' && draft.published_byte_id) {
      const existingBytes = await base44.asServiceRole.entities.Byte.filter({ id: draft.published_byte_id });
      if (existingBytes[0]) {
        console.log('[publishByte] Already published', { byteId: draft.published_byte_id });
        return Response.json({
          ok: true,
          alreadyPublished: true,
          byteId: draft.published_byte_id,
          draftId: draft_id
        });
      }
    }

    // 3. VALIDATION - Status and Content
    if (draft.status !== 'ready' && draft.status !== 'publishing') {
      return Response.json({ 
        ok: false, 
        code: 'INVALID_STATUS',
        message: `Byte must be ready to publish (current: ${draft.status})` 
      }, { status: 400 });
    }

    const hasContent = !!(draft.script_text && draft.title);
    const hasAssets = !!(draft.audio_url && draft.artwork_url);
    
    if (!hasContent || !hasAssets) {
      const missing = [];
      if (!draft.script_text) missing.push('script_text');
      if (!draft.title) missing.push('title');
      if (!draft.audio_url) missing.push('audio_url');
      if (!draft.artwork_url) missing.push('artwork_url');
      
      return Response.json({ 
        ok: false, 
        code: 'MISSING_CONTENT',
        message: 'Missing required content: ' + missing.join(', '),
        missing 
      }, { status: 400 });
    }

    // 4. LOCK - Set to publishing (atomic lock)
    await base44.asServiceRole.entities.AiByteDraft.update(draft_id, { status: 'publishing' });
    console.log('[publishByte] Status locked to publishing');

    // 5. ATOMIC TRANSACTION - Publish
    const now = new Date().toISOString();
    let byte = null;
    let feedItem = null;
    let profile = null;

    try {
      // Get channel
      const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channel_id });
      const channel = channels[0];
      
      if (!channel) {
        throw new Error('Channel not found');
      }

      // Get or create profile
      const userEmail = `ai-${channel.handle}@soundbyte.ai`;
      let profiles = await base44.asServiceRole.entities.UserProfile.filter({ username: channel.handle });
      profile = profiles[0];

      if (!profile) {
        profile = await base44.asServiceRole.entities.UserProfile.create({
          user_email: userEmail,
          username: channel.handle,
          display_name: channel.display_name,
          bio: channel.description || `AI-powered ${channel.display_name} content`,
          avatar_url: 'https://images.unsplash.com/photo-1560272564-c83b66b1ad12?w=400&h=400&fit=crop',
        });
        console.log('[publishByte] Profile created', { username: channel.handle });
      }

      // Create Byte entity
      const hashtags = channel.topics.map(t => `#${t}`).join(' ');
      const caption = `${draft.title}\n\n${hashtags}`;
      
      // Generate public_id and public_url for public bytes
      const visibility = draft.visibility || 'public';
      const publicId = visibility === 'public' ? crypto.randomUUID() : null;
      const publicUrl = visibility === 'public' ? `/@${channel.handle}/bytes/${publicId}` : null;

      byte = await base44.asServiceRole.entities.Byte.create({
        user_id: userEmail,
        user_display_name: channel.display_name,
        user_username: channel.handle,
        user_avatar_url: profile.avatar_url,
        title: draft.title,
        caption_text: caption,
        status: 'published',
        type: 'ai_voice',
        script_text: draft.script_text,
        audio_url: draft.audio_url,
        playback_url: draft.audio_url,
        audio_ready: true,
        audio_status: 'ready',
        voice_style: channel.voice_preset || 'newsroom',
        duration_seconds: draft.duration_seconds,
        visibility: visibility,
        public_id: publicId,
        public_url: publicUrl,
        topics: channel.topics,
        tags: channel.topics,
        is_ai_generated: true,
        ai_channel_id: draft.channel_id,
        channel_id: draft.channel_id, // PRIMARY: Always set channel_id
        channel_handle: channel.handle, // FALLBACK: Store for backward compatibility
        channel_name: channel.display_name,
        published_as: 'channel',
        ownerType: 'channel',
        ownerHandle: channel.handle,
        handle: channel.handle,
        generation_source: draft.generation_source || 'manual',
        generatedAt: draft.generatedAt || draft.created_date,
        source_refs: draft.sources || [],
        cover_image_url: draft.artwork_url,
        createdAt: now,
        updatedAt: now,
        publishedAt: now
      });

      console.log('[publishByte] Byte created', { byteId: byte.id });

      // Create Feed item
      feedItem = await base44.asServiceRole.entities.Feed.create({
        byteId: byte.id,
        channelId: draft.channel_id,
        title: draft.title,
        script: draft.script_text,
        audioUrl: draft.audio_url,
        coverArtUrl: draft.artwork_url,
        createdAt: now,
        authorId: userEmail
      });

      console.log('[publishByte] Feed item created', { feedItemId: feedItem.id });

      // Mark draft as published (FINAL COMMIT)
      await base44.asServiceRole.entities.AiByteDraft.update(draft_id, {
        status: 'published',
        published_byte_id: byte.id,
        published_at: now,
        publishedFeedId: feedItem.id
      });
      
      console.log('[publishByte] Transaction committed - Draft marked as published');

      // Update stats (non-critical, can fail silently)
      await base44.asServiceRole.entities.UserProfile.update(profile.id, {
        bytes_count: (profile.bytes_count || 0) + 1
      }).catch(err => console.warn('[publishByte] Failed to update profile stats:', err.message));

      await base44.asServiceRole.entities.AiChannel.update(draft.channel_id, {
        last_published_at: now
      }).catch(err => console.warn('[publishByte] Failed to update channel stats:', err.message));

      return Response.json({
        ok: true,
        success: true,
        byteId: byte.id,
        draftId: draft_id,
        feedItem,
        publishedAt: now
      });

    } catch (transactionError) {
      // ROLLBACK on any error during transaction
      console.error('[publishByte] Transaction failed, rolling back', { 
        error: transactionError.message,
        stack: transactionError.stack,
        byteCreated: !!byte,
        feedCreated: !!feedItem
      });

      // Attempt cleanup
      if (byte?.id) {
        await base44.asServiceRole.entities.Byte.delete(byte.id).catch(console.error);
      }
      if (feedItem?.id) {
        await base44.asServiceRole.entities.Feed.delete(feedItem.id).catch(console.error);
      }

      throw transactionError;
    }

  } catch (error) {
    console.error('[publishByte] Fatal error', { 
      draft_id, 
      error: error.message,
      stack: error.stack
    });

    // ROLLBACK - Return draft to ready state
    if (draft_id) {
      await base44.asServiceRole.entities.AiByteDraft.update(draft_id, {
        status: 'ready',
        editor_notes: `Publish failed: ${error.message}`
      }).catch(rollbackErr => {
        console.error('[publishByte] Rollback failed:', rollbackErr.message);
      });
    }

    return Response.json({
      ok: false,
      code: 'PUBLISH_FAILED',
      message: 'Publish failed - byte returned to ready state',
      detail: error.message
    }, { status: 500 });
  }
});