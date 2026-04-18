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
    const currentAttempts = draft.audio_attempts || 0;
    const maxAttempts = 3;

    // Check if max retries exceeded
    if (currentAttempts >= maxAttempts) {
      return Response.json({
        ok: false,
        error: 'Max retry attempts exceeded',
        message: 'This draft has already been retried 3 times. Please manually regenerate or change voice.',
      }, { status: 400 });
    }

    console.log('[generateDraftAudioWithRetry] Starting for draft', {
      draft_id,
      attempt: currentAttempts + 1,
      maxAttempts,
    });

    // Set audio_status to generating
    await base44.entities.AiByteDraft.update(draft_id, {
      audio_status: 'generating',
      audio_attempts: currentAttempts + 1,
      last_audio_attempt_at: new Date().toISOString(),
    });

    let audioUrl = null;
    let audioError = null;

    try {
      const audioResponse = await base44.asServiceRole.functions.invoke('generateByteAudio', {
        byte_id: draft_id,
        languageCode: draft.tts_language_code || 'en-US',
        voiceName: draft.tts_voice_id,
        force_regenerate: true, // Force regenerate on retry
      });

      if (!audioResponse.data?.ok) {
        audioError = audioResponse.data?.error || 'Audio generation failed';
        console.error('[generateDraftAudioWithRetry] Audio generation failed:', audioError);
      } else {
        audioUrl = audioResponse.data?.audio_url;
        console.log('[generateDraftAudioWithRetry] Audio generated successfully:', { audio_url: audioUrl });
      }
    } catch (audioErr) {
      audioError = audioErr?.message || 'Audio generation error';
      console.error('[generateDraftAudioWithRetry] Audio generation exception:', audioError);
    }

    // Update draft with result
    const updateData = {
      last_audio_attempt_at: new Date().toISOString(),
      audio_attempts: currentAttempts + 1,
    };

    if (audioUrl) {
      updateData.audio_url = audioUrl;
      updateData.audio_status = 'ready';
      updateData.audio_error = null;
      updateData.audio_generated_at = new Date().toISOString();
      console.log('[generateDraftAudioWithRetry] Audio retry successful');
    } else if (audioError) {
      updateData.audio_status = 'failed';
      updateData.audio_error = audioError.substring(0, 1000); // Truncate to 1000 chars
      console.log('[generateDraftAudioWithRetry] Audio retry failed:', audioError);
    }

    await base44.entities.AiByteDraft.update(draft_id, updateData);

    return Response.json({
      ok: !!audioUrl,
      draft_id,
      audio_url: audioUrl,
      audio_error: audioError,
      attempt: currentAttempts + 1,
      maxAttempts,
      message: audioUrl ? 'Audio generated successfully' : 'Audio generation failed',
    });
  } catch (error) {
    console.error('[generateDraftAudioWithRetry] Unexpected error:', error.message);
    return Response.json({
      ok: false,
      error: 'Unexpected error',
      message: error?.message || String(error),
    }, { status: 500 });
  }
});