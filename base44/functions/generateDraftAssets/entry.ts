import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { draft_id } = await req.json();

    if (!draft_id) {
      return Response.json({
        ok: false,
        error: 'draft_id is required',
      }, { status: 400 });
    }

    // Fetch the draft
    const drafts = await base44.entities.AiByteDraft.filter({ id: draft_id });
    if (!drafts || drafts.length === 0) {
      return Response.json({
        ok: false,
        error: 'Draft not found',
      }, { status: 404 });
    }

    const draft = drafts[0];

    console.log('[generateDraftAssets] Starting for draft', { draft_id, title: draft.title });

    // Step 1: Generate audio (call generateByteAudio for this draft)
    let audioUrl = null;
    let audioError = null;

    try {
      const audioResponse = await base44.asServiceRole.functions.invoke('generateByteAudio', {
        byte_id: draft_id,
        languageCode: draft.tts_language_code || 'en-US',
        voiceName: draft.tts_voice_id,
        force_regenerate: false,
      });

      if (!audioResponse.data?.ok) {
        audioError = audioResponse.data?.error || 'Audio generation failed';
        console.error('[generateDraftAssets] Audio generation failed:', audioError);
      } else {
        audioUrl = audioResponse.data?.audio_url;
        console.log('[generateDraftAssets] Audio generated:', { audio_url: audioUrl });
      }
    } catch (audioErr) {
      audioError = audioErr?.message || 'Audio generation error';
      console.error('[generateDraftAssets] Audio generation exception:', audioError);
    }

    // Step 2: Generate artwork (if function exists, otherwise skip)
    let artworkUrl = null;
    let artworkError = null;

    try {
      const artworkResponse = await base44.asServiceRole.functions.invoke('generateArtwork', {
        draft_id: draft_id,
        title: draft.title,
        topics: draft.topics || [],
      });

      if (!artworkResponse.data?.ok) {
        artworkError = artworkResponse.data?.error || 'Artwork generation failed';
        console.warn('[generateDraftAssets] Artwork generation failed:', artworkError);
      } else {
        artworkUrl = artworkResponse.data?.artwork_url;
        console.log('[generateDraftAssets] Artwork generated:', { artwork_url: artworkUrl });
      }
    } catch (artworkErr) {
      artworkError = artworkErr?.message || 'Artwork generation error';
      console.warn('[generateDraftAssets] Artwork generation exception:', artworkError);
      // Don't fail entirely if artwork fails
    }

    // Step 3: Update draft with results (keep draft in review queue, separate audio status)
    const updateData = {
      assets_generated_at: new Date().toISOString(),
      last_audio_attempt_at: new Date().toISOString(),
      audio_attempts: (draft.audio_attempts || 0) + 1,
    };

    if (audioUrl) {
      updateData.audio_url = audioUrl;
      updateData.audio_status = 'ready';
      updateData.audio_generated_at = new Date().toISOString();
      updateData.audio_error = null;
    } else if (audioError) {
      updateData.audio_status = 'failed';
      updateData.audio_error = audioError.substring(0, 1000); // Truncate to 1000 chars
      // Draft stays in 'review' status - do not change it
    }

    if (artworkUrl) {
      updateData.artwork_url = artworkUrl;
    }

    await base44.entities.AiByteDraft.update(draft_id, updateData);

    // Determine overall success (audio should be ready)
    const success = !!audioUrl;
    
    console.log('[generateDraftAssets] Complete', { draft_id, success, audioUrl, artworkUrl });

    return Response.json({
      ok: success,
      draft_id,
      audio_url: audioUrl,
      audio_error: audioError,
      artwork_url: artworkUrl,
      artwork_error: artworkError,
      message: success ? 'Assets generated' : 'Partial success',
    });
  } catch (error) {
    console.error('[generateDraftAssets] Unexpected error:', error.message);
    return Response.json({
      ok: false,
      error: 'Unexpected error',
      message: error?.message || String(error),
    }, { status: 500 });
  }
});