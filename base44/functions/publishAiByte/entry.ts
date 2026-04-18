import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    console.log('[publishAiByte] Starting publish process');
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      console.error('[publishAiByte] Access denied - admin only');
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const { draft_id } = await req.json();
    console.log('[publishAiByte] Received request', { draft_id });

    if (!draft_id) {
      console.error('[publishAiByte] No draft_id provided');
      return Response.json({ error: 'draft_id required' }, { status: 400 });
    }

    // Get draft
    console.log('[publishAiByte] Fetching draft', { draft_id });
    const draft = await base44.asServiceRole.entities.AiByteDraft.get(draft_id);
    if (!draft) {
      console.error('[publishAiByte] Draft not found', { draft_id });
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }
    console.log('[publishAiByte] Draft retrieved', { 
      draft_id: draft.id, 
      channel_id: draft.channel_id,
      has_audio: !!draft.audio_url,
      audio_url: draft.audio_url
    });

    // CRITICAL: Validate channel_id exists
    if (!draft.channel_id) {
      console.error('[publishAiByte] PUBLISH BLOCKED: Draft has no channel_id', { draft_id: draft.id, title: draft.title });
      return Response.json({ error: 'Draft has no channel_id. Cannot publish.' }, { status: 400 });
    }

    // Validate script exists
    const finalScript = draft.script_final_text || draft.script_generated_text;
    if (!finalScript || finalScript.trim().length === 0) {
      console.error('[publishAiByte] No script available', { draft_id: draft.id });
      return Response.json({ error: 'No script available' }, { status: 400 });
    }

    console.log('[publishAiByte] Publishing draft:', {
      draft_id: draft.id,
      draft_channel_id: draft.channel_id,
      title: draft.title,
      has_audio: !!draft.audio_url,
    });

    // Generate audio if missing
    let audioUrl = draft.audio_url;
    console.log('[publishAiByte] Checking audioUrl', { draft_id, existing_audio_url: audioUrl });

    if (!audioUrl) {
      console.log('[publishAiByte] No existing audioUrl, attempting to generate audio', { draft_id });
      try {
        const audioResponse = await base44.asServiceRole.functions.invoke('generateDraftAudio', {
          draft_id,
        });
        console.log('[publishAiByte] Audio generation response received', { draft_id, response_data: audioResponse.data });
        audioUrl = audioResponse.data?.audio_url;

        if (!audioUrl) {
          console.error('[publishAiByte] Audio generation failed, no audio_url returned', { draft_id, audioResponse: audioResponse.data });
          return Response.json({ error: 'Audio generation failed', error_step: 'tts' }, { status: 500 });
        }
        console.log('[publishAiByte] Audio generated successfully', { draft_id, new_audio_url: audioUrl });
      } catch (e) {
        console.error('[publishAiByte] Exception during audio generation', { draft_id, error: e.message, stack: e.stack });
        return Response.json({ error: e.message, error_step: 'tts' }, { status: 500 });
      }
    } else {
      console.log('[publishAiByte] Using existing audioUrl', { draft_id, audioUrl });
    }

    // Prepare caption with hashtags from draft
    const captionText = draft.caption_text || draft.hashtags?.map(t => `#${t}`).join(' ') || draft.topics?.map(t => `#${t}`).join(' ') || '';
    console.log('[publishAiByte] Caption text generated', { draft_id, captionText });

    // Get channel for public URL generation
    console.log('[publishAiByte] Fetching channel', { channel_id: draft.channel_id });
    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channel_id);
    
    if (!channel) {
      console.error('[publishAiByte] Channel not found', { draft_id, channel_id: draft.channel_id });
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }
    console.log('[publishAiByte] Channel retrieved', { draft_id, channel_handle: channel.handle, channel_name: channel.display_name });
    
    // Generate public_id and public_url for public bytes
    const visibility = draft.visibility || 'public';
    const publicId = visibility === 'public' ? crypto.randomUUID() : null;
    const publicUrl = visibility === 'public' && channel ? `/@${channel.handle}/bytes/${publicId}` : null;
    console.log('[publishAiByte] Public URL info', { draft_id, visibility, publicId, publicUrl });

    // Create Byte record - Published as CHANNEL
    console.log('[publishAiByte] Creating Byte record', { draft_id });
    const byte = await base44.asServiceRole.entities.Byte.create({
      // CRITICAL: Channel as author
      published_as: 'channel',
      channel_id: draft.channel_id,
      channel_name: channel.display_name,
      channel_handle: channel.handle,
      
      // Internal auditing only
      created_by_user_id: user.email,
      user_id: user.email, // Keep for backward compatibility
      
      // Content
      title: draft.title,
      caption_text: captionText,
      script_text: finalScript,
      status: 'published',
      type: 'ai_voice',
      audio_url: audioUrl,
      playback_url: audioUrl,
      audio_status: 'ready',
      tts_voice_id: draft.tts_voice_id,
      tts_voice_used: draft.tts_voice_used,
      tts_provider_used: draft.tts_provider_used,
      tts_language_code: draft.tts_language_code,
      cover_image_url: draft.artwork_url,
      duration_seconds: draft.duration_seconds,
      visibility: visibility,
      public_id: publicId,
      public_url: publicUrl,
      ai_channel_id: draft.channel_id,
      is_ai_generated: true,
      generation_source: draft.generation_source || 'manual',
      source_refs: draft.sources?.map(s => ({
        title: s.title,
        url: s.url,
        publisher: s.publisher,
        quote: s.quote
      })) || [],
      // Persist audio metadata from draft
      audio_generated_at: draft.audio_generated_at,
      audio_cache_key: draft.audio_cache_key,
      script_text_hash: draft.script_text_hash,
    });

    console.log('[publishAiByte] ✅ Byte created successfully:', {
      byte_id: byte.id,
      byte_channel_id: byte.ai_channel_id,
      draft_channel_id: draft.channel_id,
      channel_match: byte.ai_channel_id === draft.channel_id,
    });

    // Update draft status
    console.log('[publishAiByte] Updating draft status to published', { draft_id });
    await base44.asServiceRole.entities.AiByteDraft.update(draft_id, {
      status: 'published',
      published_at: new Date().toISOString(),
      published_byte_id: byte.id,
    });
    console.log('[publishAiByte] ✅ Draft status updated', { draft_id });

    console.log('[publishAiByte] ✅ Publish completed successfully', { draft_id, byte_id: byte.id });
    return Response.json({
      ok: true,
      byte_id: byte.id,
      message: 'Published successfully'
    });
  } catch (error) {
    console.error('[publishAiByte] ❌ ERROR:', error.message, { stack: error.stack });
    return Response.json({ error: error.message }, { status: 500 });
  }
});