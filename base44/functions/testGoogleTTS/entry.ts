import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const GOOGLE_TTS_API_KEY = Deno.env.get('GOOGLE_TTS_API_KEY');

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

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

    const testText = 'Health check test. Text to speech is working.';
    const voiceName = 'en-US-Chirp-HD-F';
    const startTime = Date.now();

    try {
      const payload = {
        input: {
          text: testText,
        },
        voice: {
          languageCode: 'en-US',
          name: voiceName,
        },
        audioConfig: {
          audioEncoding: 'MP3',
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

      const latency = Date.now() - startTime;

      if (!response.ok) {
        const error = await response.text();
        return Response.json({
          ok: false,
          status: '❌',
          error: `API Error ${response.status}: ${error}`,
          latency_ms: latency,
          voice_used: voiceName,
          audio_url: null,
        });
      }

      const result = await response.json();

      if (!result.audioContent) {
        return Response.json({
          ok: false,
          status: '❌',
          error: 'No audioContent in response',
          latency_ms: latency,
          voice_used: voiceName,
          audio_url: null,
        });
      }

      // Upload audio to storage for playback
      const binaryString = atob(result.audioContent);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/mpeg' });

      const uploadResponse = await base44.integrations.Core.UploadFile({
        file: blob,
      });

      return Response.json({
        ok: true,
        status: '✅',
        latency_ms: latency,
        voice_used: voiceName,
        audio_url: uploadResponse.file_url,
        error: null,
      });
    } catch (error) {
      const latency = Date.now() - startTime;
      return Response.json({
        ok: false,
        status: '❌',
        error: error.message,
        latency_ms: latency,
        voice_used: voiceName,
        audio_url: null,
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