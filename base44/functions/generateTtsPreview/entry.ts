import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

async function computeAudioHash(scriptText, voiceId) {
  const hashInput = scriptText + voiceId;
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(hashInput));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function synthesizeText(text, voiceId, languageCode = 'en-US') {
  const googleApiKey = Deno.env.get('GOOGLE_TTS_API_KEY') || Deno.env.get('GOOGLE_API_KEY');
  if (!googleApiKey) {
    throw new Error('Google TTS API key not configured');
  }

  const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${googleApiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode,
        name: voiceId,
      },
      audioConfig: {
        audioEncoding: 'MP3',
        pitch: 0,
        speakingRate: 1.0,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google TTS API error: ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  return data.audioContent; // base64 encoded
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ 
        ok: false, 
        errorCode: 'UNAUTHORIZED',
        message: 'User not authenticated',
        provider: 'google'
      }, { status: 401 });
    }

    const { draft_id } = await req.json();

    if (!draft_id) {
      return Response.json({ 
        ok: false, 
        errorCode: 'DRAFT_ID_REQUIRED',
        message: 'draft_id is required',
        provider: 'google'
      }, { status: 400 });
    }

    // Fetch draft
    const draft = await base44.entities.AiByteDraft.get(draft_id);
    if (!draft) {
      return Response.json({ 
        ok: false, 
        errorCode: 'DRAFT_NOT_FOUND',
        message: 'Draft not found',
        provider: 'google'
      }, { status: 404 });
    }

    // Validate script
    if (!draft.script_final_text || draft.script_final_text.trim().length === 0) {
      return Response.json({ 
        ok: false, 
        errorCode: 'NO_SCRIPT',
        message: 'Draft has no script text',
        provider: 'google'
      }, { status: 400 });
    }

    // Check cache
    const computedHash = await computeAudioHash(draft.script_final_text, draft.tts_voice_id);
    if (draft.preview_audio_hash === computedHash && draft.tts_preview_url) {
      // Cache hit - return existing preview (standardized contract)
      return Response.json({
        ok: true,
        audioUrl: draft.tts_preview_url,
        voiceId: draft.tts_voice_id,
        provider: 'google',
        message: 'Using cached preview audio',
      });
    }

    // Mark as generating
    await base44.entities.AiByteDraft.update(draft_id, {
      preview_status: 'generating',
    });

    try {
      // Synthesize audio
      const audioBase64 = await synthesizeText(
        draft.script_final_text,
        draft.tts_voice_id,
        'en-US'
      );

      // Convert base64 to blob and upload
      const audioBuffer = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0));
      const audioBlob = new Blob([audioBuffer], { type: 'audio/mpeg' });

      // Upload to storage
      const uploadResponse = await base44.integrations.Core.UploadFile({
        file: audioBlob,
      });

      const previewUrl = uploadResponse.file_url;
      const charCount = draft.script_final_text.length;

      // Update draft with preview data
      await base44.entities.AiByteDraft.update(draft_id, {
        tts_preview_url: previewUrl,
        preview_audio_hash: computedHash,
        audio_chars: charCount,
        preview_status: 'ready',
      });

      return Response.json({
        ok: true,
        audioUrl: previewUrl,
        voiceId: draft.tts_voice_id,
        provider: 'google',
        message: 'Preview audio generated',
      });
    } catch (e) {
      // Mark as error but don't fail the draft
      await base44.entities.AiByteDraft.update(draft_id, {
        preview_status: 'error',
        error_step: 'TTS_PREVIEW',
        error_message: e.message,
      });

      throw e;
    }
  } catch (error) {
    console.error('Error generating TTS preview:', error);
    return Response.json({
      ok: false,
      errorCode: 'TTS_PREVIEW_FAILED',
      message: error.message,
      provider: 'google',
    }, { status: 500 });
  }
});