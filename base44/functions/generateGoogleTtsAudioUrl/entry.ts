import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Shared utility: Generate Google TTS audio and upload to storage
 * Single source of truth for TTS generation (used by voice testing + byte generation)
 * 
 * Standardized response contract:
 * { ok: boolean, audioUrl?: string, voiceId?: string, encoding?: "MP3", latencyMs?: number, provider?: "google", errorCode?: string, message?: string }
 * 
 * @param {string} text - Text to synthesize
 * @param {string} voiceId - Full voice ID (e.g., "en-US-Chirp3-HD-Achird")
 * @param {Object} controls - Optional audio controls { pitch, speakingRate }
 * @param {string} encoding - Audio encoding (default: "MP3")
 */
Deno.serve(async (req) => {
  const startTime = Date.now();
  const body = await req.json();
  const { text, voiceId, controls = {}, encoding = 'MP3', byteId } = body;

  // Helper to create structured log event
  const createLogEvent = (eventType, details) => ({
    timestamp: new Date().toISOString(),
    eventType,
    ...details,
  });

  // Helper to update byte with latest TTS event
  const updateByteEvent = async (base44, eventType, details) => {
    if (!byteId) return;
    try {
      const event = createLogEvent(eventType, details);
      await base44.asServiceRole.entities.Byte.update(byteId, {
        lastTtsEvent: JSON.stringify(event),
      });
    } catch (e) {
      console.error('Failed to update Byte with TTS event:', e.message);
    }
  };

  // Validate inputs
  if (!text || !voiceId) {
    return Response.json({
      ok: false,
      errorCode: 'MISSING_PARAMS',
      message: 'text and voiceId are required',
      provider: 'google',
    }, { status: 400 });
  }

  try {
    const base44 = createClientFromRequest(req);
    const googleApiKey = Deno.env.get('GOOGLE_TTS_API_KEY');

    if (!googleApiKey) {
      console.error('❌ GOOGLE_TTS_API_KEY not configured');
      const latencyMs = Date.now() - startTime;
      return Response.json({
        ok: false,
        errorCode: 'API_KEY_MISSING',
        message: 'Google TTS API key not configured',
        voiceId,
        encoding,
        latencyMs,
        provider: 'google',
      }, { status: 500 });
    }

    // Log: TTS request sent
    const requestEvent = {
      voiceId,
      encoding,
      textLen: text.length,
    };
    console.log('🎙️ tts.request.sent', requestEvent);
    await updateByteEvent(base44, 'tts.request.sent', requestEvent);

    // Call Google TTS API (Chirp3-HD)
    const ttsUrl = 'https://texttospeech.googleapis.com/v1/text:synthesize';
    const ttsPayload = {
      input: { text },
      voice: {
        languageCode: 'en-US',
        name: voiceId,
      },
      audioConfig: {
        audioEncoding: encoding,
        pitch: controls.pitch || 0,
        speakingRate: controls.speakingRate || 1.0,
      },
    };

    const ttsResponse = await fetch(`${ttsUrl}?key=${googleApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ttsPayload),
    });

    const ttsData = await ttsResponse.json();
    const hasAudioContent = !!ttsData.audioContent;

    // Log: TTS response received
    const responseEvent = {
      hasAudioContent,
      status: ttsResponse.status,
    };
    console.log('🎙️ tts.response.received', responseEvent);
    await updateByteEvent(base44, 'tts.response.received', responseEvent);

    if (!ttsResponse.ok) {
      throw new Error(`Google TTS API failed: ${ttsResponse.status}`);
    }

    if (!hasAudioContent) {
      throw new Error('No audioContent in TTS response');
    }

    // Convert base64 → binary
    const binaryString = atob(ttsData.audioContent);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const audioBlob = new Blob([bytes], { type: 'audio/mpeg' });

    // Log: Upload start
    const uploadStartEvent = {
      bytes: audioBlob.size,
    };
    console.log('🎙️ tts.upload.start', uploadStartEvent);
    await updateByteEvent(base44, 'tts.upload.start', uploadStartEvent);

    // Upload using the user's context (not service role) like the demo does
    const uploadResponse = await base44.integrations.Core.UploadFile({
      file: audioBlob,
    });

    // STRICT: If audioContent was received, upload MUST succeed and return audioUrl
    if (!uploadResponse?.file_url) {
      const uploadFailEvent = {
        errorCode: 'UPLOAD_FAILED',
        message: 'Failed to upload audio to storage',
      };
      console.error('🎙️ tts.fail (upload)', uploadFailEvent);
      await updateByteEvent(base44, 'tts.fail', uploadFailEvent);

      const latencyMs = Date.now() - startTime;
      return Response.json({
        ok: false,
        errorCode: 'UPLOAD_FAILED',
        message: 'Failed to upload audio to storage',
        voiceId,
        encoding,
        latencyMs,
        provider: 'google',
      }, { status: 500 });
    }

    // Log: Upload complete
    const uploadDoneEvent = {
      audioUrl: uploadResponse.file_url,
    };
    console.log('🎙️ tts.upload.done', uploadDoneEvent);
    await updateByteEvent(base44, 'tts.upload.done', uploadDoneEvent);

    // Return success response (standardized contract) - ONLY with valid audioUrl
    const latencyMs = Date.now() - startTime;
    return Response.json({
      ok: true,
      audioUrl: uploadResponse.file_url,
      voiceId,
      encoding,
      latencyMs,
      provider: 'google',
    });
  } catch (error) {
    // Log: TTS failure
    const failEvent = {
      errorCode: 'TTS_GENERATION_FAILED',
      message: error.message,
    };
    console.error('🎙️ tts.fail', failEvent);
    if (byteId) {
      try {
        const base44 = createClientFromRequest(req);
        await base44.asServiceRole.entities.Byte.update(byteId, {
          lastTtsEvent: JSON.stringify(createLogEvent('tts.fail', failEvent)),
        });
      } catch (e) {
        console.error('Failed to log TTS failure:', e.message);
      }
    }

    const latencyMs = Date.now() - startTime;
    return Response.json({
      ok: false,
      errorCode: 'TTS_GENERATION_FAILED',
      message: error.message || 'Failed to generate TTS audio',
      voiceId,
      encoding,
      latencyMs,
      provider: 'google',
    }, { status: 500 });
  }
});