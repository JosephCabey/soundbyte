import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const GOOGLE_TTS_API_KEY = Deno.env.get('GOOGLE_TTS_API_KEY');

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Founder/admin only
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    if (!GOOGLE_TTS_API_KEY) {
      return Response.json({
        ok: false,
        status: '❌',
        error: 'GOOGLE_TTS_API_KEY not configured',
        latency_ms: 0,
        voice_used: null,
        audio_url: null,
      });
    }

    // Parse inputs
    const { text, voiceName, speakingRate = 1.0, useMarkup = false, customPronunciations = [] } = await req.json();

    // Normalize & validate inputs
    let normalizedText = (text ?? '').trim();
    if (!normalizedText) {
      return Response.json({
        ok: false,
        status: '❌',
        error: 'EMPTY_TEXT: Test text cannot be empty',
        latency_ms: 0,
        voice_used: null,
        audio_url: null,
        encoding: 'MP3',
      });
    }

    if (normalizedText.length > 500) {
      normalizedText = normalizedText.slice(0, 500);
    }

    // Use voice from registry (already validated)
    const googleVoiceName = voiceName || 'en-US-Chirp3-HD-Achird';

    const resolvedVoice = googleVoiceName.split('-').pop() || 'Unknown';
    let resolvedEncoding = 'MP3';

    // Attempt TTS synthesis
    const startTime = Date.now();
    let audioBase64 = null;
    let statusCode = null;
    let errorMessage = null;

    try {
      // Clamp speaking rate
      const clampedRate = Math.max(0.25, Math.min(2.0, speakingRate));

      // Build input object based on markup mode
      const inputObj = useMarkup ? { markup: normalizedText } : { text: normalizedText };

      // Add custom pronunciations if provided
      if (customPronunciations && customPronunciations.length > 0) {
        inputObj.custom_pronunciations = customPronunciations.map(cp => ({
          phrase: cp.phrase,
          phonetic_encoding: cp.encoding || 'PHONETIC_ENCODING_IPA',
          pronunciation: cp.pronunciation,
        }));
      }

      const payload = {
        input: inputObj,
        voice: {
          languageCode: googleVoiceName.split('-').slice(0, 2).join('-') || 'en-US',
          name: googleVoiceName,
        },
        audioConfig: {
          audioEncoding: resolvedEncoding,
          speaking_rate: clampedRate,
          pitch: 0.0,
        },
      };

      const response = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      statusCode = response.status;
      const latency = Date.now() - startTime;

      if (!response.ok) {
        const errorText = await response.text();
        errorMessage = `HTTP ${response.status}: ${errorText}`;

        return Response.json({
          ok: false,
          status: '❌',
          error: errorMessage,
          latency_ms: latency,
          voice_used: resolvedVoice,
          audio_url: null,
          encoding: resolvedEncoding,
          status_code: statusCode,
        });
      }

      const result = await response.json();

      if (!result.audioContent) {
        return Response.json({
          ok: false,
          status: '❌',
          error: 'No audioContent in response',
          latency_ms: latency,
          voice_used: resolvedVoice,
          audio_url: null,
          encoding: resolvedEncoding,
          status_code: 200,
        });
      }

      audioBase64 = result.audioContent;

      // Return base64 data URL for inline playback
      const audioDataUrl = `data:audio/mpeg;base64,${audioBase64}`;

      return Response.json({
        ok: true,
        status: '✅',
        latency_ms: latency,
        voice_used: resolvedVoice,
        audio_url: audioDataUrl,
        encoding: 'MP3',
        status_code: 200,
        error: null,
      });
    } catch (ttsError) {
      const latency = Date.now() - startTime;
      return Response.json({
        ok: false,
        status: '❌',
        error: ttsError.message,
        latency_ms: latency,
        voice_used: resolvedVoice,
        audio_url: null,
        encoding: 'MP3',
        status_code: statusCode,
      });
    }
  } catch (error) {
    return Response.json({
      ok: false,
      status: '❌',
      error: 'Unexpected server error',
      latency_ms: 0,
      voice_used: null,
      audio_url: null,
    });
  }
});