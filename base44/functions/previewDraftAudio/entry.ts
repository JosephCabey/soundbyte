import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { synthesizeGoogleTTS } from './synthesizeGoogleTTS.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { draft_id, override_text } = await req.json();

    if (!draft_id) {
      return Response.json({ error: 'draft_id required' }, { status: 400 });
    }

    // Load draft
    const drafts = await base44.entities.AiByteDraft.filter({ id: draft_id });
    if (!drafts || drafts.length === 0) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }
    const draft = drafts[0];

    // Get and validate text to preview
    let textToPreview = override_text || draft.script_text || '';
    
    // Guard 1: Reject empty
    if (!textToPreview || textToPreview.trim().length === 0) {
      return Response.json({
        ok: false,
        error: 'No script text yet — add text to preview',
        code: 'EMPTY_SCRIPT',
      }, { status: 400 });
    }

    // Guard 2: Reject placeholder/error text
    if (textToPreview.includes('Script generation failed')) {
      return Response.json({
        ok: false,
        error: 'No script text yet — add text to preview',
        code: 'INVALID_SCRIPT',
      }, { status: 400 });
    }

    // Normalize: strip brackets, collapse whitespace
    textToPreview = textToPreview.replace(/\[.*?\]/g, '');
    textToPreview = textToPreview.replace(/\s+/g, ' ').trim();

    // Guard 3: Reject if normalized text is too short
    if (textToPreview.length < 20) {
      return Response.json({
        ok: false,
        error: 'Script too short to preview',
        code: 'TEXT_TOO_SHORT',
      }, { status: 400 });
    }

    // Load TTS config (same as generateDraftAudio)
    const ttsConfigs = await base44.entities.TTSConfig.filter({});
    const ttsConfig = ttsConfigs?.[0] || {
      provider: 'google_tts',
      language_code: 'en-US',
      voice_name: 'en-US-Chirp3-HD-Achird',
      audio_encoding: 'MP3',
      speaking_rate: 1.0,
      pitch: 0.0,
    };

    // Synthesize using shared pipeline (same as health check)
    const startTime = Date.now();
    let audioContent;
    try {
      const result = await synthesizeGoogleTTS(textToPreview, ttsConfig);
      audioContent = result.audioContent;
    } catch (error) {
      console.error('[previewDraftAudio] Synthesis error:', error.message);
      return Response.json({
        ok: false,
        error: 'TTS error — see debug',
        code: 'TTS_ERROR',
        details: error.message,
      }, { status: 200 });
    }

    const latency = Date.now() - startTime;

    // Upload to storage (preview is temporary, not persisted to draft)
    const binaryString = atob(audioContent);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'audio/mpeg' });

    let previewUrl;
    try {
      const uploadResponse = await base44.integrations.Core.UploadFile({
        file: blob,
      });
      previewUrl = uploadResponse.file_url;
    } catch (uploadError) {
      console.error('[previewDraftAudio] Upload error:', uploadError.message);
      return Response.json({
        ok: false,
        error: 'TTS error — see debug',
        code: 'UPLOAD_ERROR',
        details: uploadError.message,
      }, { status: 200 });
    }

    return Response.json({
      ok: true,
      preview_audio_url: previewUrl,
      voice: ttsConfig.voice_name,
      latency_ms: latency,
    });
  } catch (error) {
    console.error('[previewDraftAudio] Unexpected error:', error.message);
    return Response.json({
      ok: false,
      error: 'Internal server error',
    }, { status: 500 });
  }
});