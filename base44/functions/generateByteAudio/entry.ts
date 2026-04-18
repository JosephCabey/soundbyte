import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const DEFAULT_LANGUAGE = Deno.env.get('GOOGLE_TTS_DEFAULT_LANGUAGE') || 'en-US';
const DEFAULT_VOICE = Deno.env.get('GOOGLE_TTS_DEFAULT_VOICE') || 'en-US-Chirp3-HD-Achird';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { byte_id, force_regenerate = false } = await req.json();

    // Step 0: Validate inputs
    if (!byte_id) {
      return Response.json({ 
        ok: false, 
        error: 'byte_id is required' 
      }, { status: 400 });
    }

    let byte;
    try {
      // Try fetching as Byte first, then as AiByteDraft
        const [byteResult] = await Promise.all([
          base44.entities.Byte.filter({ id: byte_id }).catch(() => []),
          base44.entities.AiByteDraft.filter({ id: byte_id }).catch(() => [])
        ]);

        let bytes = byteResult || [];

        if (!bytes || bytes.length === 0) {
          // Try as draft
          const drafts = await base44.entities.AiByteDraft.filter({ id: byte_id }).catch(() => []);
          if (!drafts || drafts.length === 0) {
            return Response.json({ 
              ok: false, 
              error: 'Byte or draft not found' 
            }, { status: 404 });
          }
          byte = drafts[0];
        } else {
          byte = bytes[0];
        }
    } catch (e) {
      return Response.json({ 
        ok: false, 
        error: 'Failed to fetch byte/draft',
        byte_id 
      }, { status: 400 });
    }

    // ===== SCRIPT GUARD =====
    // Normalize script_text into clean string
    let raw = byte.script_text || byte.script || null;
    let normalized = '';

    if (raw === null || raw === undefined) {
      normalized = '';
    } else if (typeof raw === 'string') {
      normalized = raw;
    } else if (typeof raw === 'object') {
      normalized = JSON.stringify(raw);
    } else {
      normalized = String(raw);
    }

    // Clean: strip HTML, collapse whitespace, remove null bytes
    normalized = normalized.replace(/<[^>]*>/g, ' '); // Strip HTML
    normalized = normalized.replace(/\s+/g, ' ').trim(); // Collapse whitespace
    normalized = normalized.replace(/\u0000/g, ''); // Strip null bytes

    // Validate: minimum 5 characters
    if (normalized.length < 5) {
      const isDraft = !!byte.channel_id;
      const errorMsg = 'EMPTY_SCRIPT: script_text is empty after normalization';

      if (isDraft) {
        await base44.entities.AiByteDraft.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      } else {
        await base44.entities.Byte.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      }

      return Response.json({
        ok: false,
        byte_id,
        audio_status: 'failed',
        error: errorMsg,
        code: 'EMPTY_SCRIPT',
      }, { status: 200 });
    }

    // Cap at 4500 characters
    if (normalized.length > 4500) {
      normalized = normalized.slice(0, 4500) + '…';
    }

    // Race-condition protection: check if script is still generating
    if (byte.script_status && byte.script_status !== 'ready') {
      const isDraft = !!byte.channel_id;
      const errorMsg = 'SCRIPT_NOT_READY: Script still generating';

      if (isDraft) {
        await base44.entities.AiByteDraft.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      } else {
        await base44.entities.Byte.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      }

      return Response.json({
        ok: false,
        byte_id,
        audio_status: 'failed',
        error: errorMsg,
        code: 'SCRIPT_NOT_READY',
      }, { status: 200 });
    }

    // Step 1: Resolve language and voice
    let resolvedLanguage = byte.tts_language_code || byte.tts_language_code;

    // If byte is AI-generated, try channel defaults
    if (!resolvedLanguage && byte.ai_channel_id) {
      try {
        const channels = await base44.entities.AiChannel.filter({ id: byte.ai_channel_id });
        if (channels && channels.length > 0) {
          resolvedLanguage = channels[0].tts_language_code;
        }
      } catch (e) {
        console.warn('[generateByteAudio] Failed to fetch channel');
      }
    }

    resolvedLanguage = resolvedLanguage || DEFAULT_LANGUAGE;

    // Voice resolver with allowlist
    const VOICE_ALLOWLIST = ['Achird'];
    let resolvedVoice = byte.tts_voice_id;

    if (!resolvedVoice && byte.ai_channel_id) {
      try {
        const channels = await base44.entities.AiChannel.filter({ id: byte.ai_channel_id });
        if (channels && channels.length > 0) {
          resolvedVoice = channels[0].tts_voice_id;
        }
      } catch (e) {
        console.warn('[generateByteAudio] Failed to fetch channel voice');
      }
    }

    // Apply allowlist fallback
    if (!resolvedVoice || !VOICE_ALLOWLIST.includes(resolvedVoice)) {
      resolvedVoice = 'Achird';
    }

    // Guardrail: voice should match language code (relaxed for Google voices which use different naming)
    // Skip strict validation since Google voices have different naming conventions

    // Step 2: Set byte to pending
    await base44.entities.Byte.update(byte_id, {
      audio_status: 'pending',
      audio_error: null,
      tts_provider_used: 'google',
    });

    // Step 3: Call shared generateGoogleTtsAudioUrl (single source of truth)
    let audioUrl;
    try {
      const voiceId = `en-US-Chirp3-HD-${resolvedVoice}`;
      console.log('[generateByteAudio] Calling generateGoogleTtsAudioUrl', { voiceId, textLength: normalized.length });
      
      const ttsResponse = await base44.asServiceRole.functions.invoke('generateGoogleTtsAudioUrl', {
        text: normalized,
        voiceId,
        controls: { speakingRate: 1.0, pitch: 0 },
        encoding: 'MP3',
      });

      if (!ttsResponse?.data?.ok) {
        const error = ttsResponse?.data?.message || 'TTS generation failed';
        throw new Error(error);
      }

      audioUrl = ttsResponse.data.audioUrl;
      if (!audioUrl) {
        throw new Error('NO_AUDIO_URL_FROM_TTS');
      }
      console.log('[generateByteAudio] TTS success, audio URL:', audioUrl);
    } catch (ttsError) {
      const errorMsg = ttsError?.message || 'Unknown TTS error';
      console.error('[generateByteAudio] TTS generation failed:', errorMsg);

      // Update based on entity type
      if (byte.channel_id) {
        await base44.entities.AiByteDraft.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      } else {
        await base44.entities.Byte.update(byte_id, {
          audio_status: 'failed',
          audio_error: errorMsg,
        });
      }

      return Response.json({
        ok: false,
        byte_id,
        audio_status: 'failed',
        error: errorMsg,
      }, { status: 200 });
    }

    // Step 6: Attach audio URL and mark ready
    if (byte.channel_id) {
      // This is a draft
      await base44.entities.AiByteDraft.update(byte_id, {
        audio_url: audioUrl,
        audio_status: 'ready',
        audio_error: null,
        script_text: normalized,
        tts_voice_id: resolvedVoice,
        tts_language_code: resolvedLanguage,
        tts_provider_used: 'google_cloud_tts',
        tts_voice_used: resolvedVoice,
        assets_generated_at: new Date().toISOString(),
      });
    } else {
      // This is a byte
      await base44.entities.Byte.update(byte_id, {
        audio_url: audioUrl,
        audio_status: 'ready',
        audio_error: null,
        script_text: normalized,
        tts_voice_id: resolvedVoice,
        tts_language_code: resolvedLanguage,
        tts_provider_used: 'google_cloud_tts',
        tts_voice_used: resolvedVoice,
      });
    }

    console.log('[generateByteAudio] Success', { byte_id, voice: resolvedVoice, language: resolvedLanguage });

    return Response.json({
      ok: true,
      byte_id,
      audio_status: 'ready',
      audio_url: audioUrl,
    });
  } catch (error) {
    console.error('[generateByteAudio] Unexpected error:', error.message);
    return Response.json({
      ok: false,
      error: 'Unexpected error',
      details: error.message,
    }, { status: 200 });
  }
});