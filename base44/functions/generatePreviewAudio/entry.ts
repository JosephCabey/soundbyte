import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Lightweight preview audio generator - NO database writes, NO byte creation
Deno.serve(async (req) => {
  const startTime = Date.now();
  
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { script_text, voice_id, speaking_rate, pitch } = await req.json();

    if (!script_text) {
      return Response.json({ error: 'script_text is required' }, { status: 400 });
    }

    console.log('preview_audio_start', { 
      voice_id: voice_id || 'neutral_newsroom',
      speaking_rate: speaking_rate || 1.0,
      script_length: script_text.length 
    });

    // Truncate to ~10 seconds (25 words max)
    const words = script_text.split(/\s+/);
    const previewText = words.slice(0, 25).join(' ') + (words.length > 25 ? '...' : '');

    const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
    if (!ELEVENLABS_API_KEY) {
      throw new Error('ELEVENLABS_API_KEY not configured');
    }

    // Voice mapping with fallback
    const voiceMapping = {
      'neutral_newsroom': 'JBFqnCBsd6RMkjVDRZzb',
      'sports_hype': 'EXAVITQu4vr4xnSDxMaL',
      'calm_analyst': '21m00Tcm4TlvDq8ikWAM',
      'comedic_bright': 'TxGEqnHWrfWFTfGW9XjX',
      'tech_crisp': 'pNInz6obpgDQGcFmaJgB',
      'music_warm': 'VR6AewLTigWG4xSOukaG',
    };

    let elevenLabsVoiceId = voiceMapping[voice_id] || voiceMapping['neutral_newsroom'];
    let usedFallback = false;

    // 3 second timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    let response;
    try {
      response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${elevenLabsVoiceId}`, {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': ELEVENLABS_API_KEY,
        },
        body: JSON.stringify({
          text: previewText,
          model_id: 'eleven_monolingual_v1',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          }
        }),
        signal: controller.signal
      });
    } catch (error) {
      clearTimeout(timeoutId);
      
      if (error.name === 'AbortError') {
        console.error('preview_audio_failure', { error_code: 'TIMEOUT', duration: Date.now() - startTime });
        return Response.json({ 
          error: 'Preview generation timeout (>3s). Please try again.',
          error_code: 'TIMEOUT'
        }, { status: 408 });
      }
      throw error;
    }

    clearTimeout(timeoutId);

    // If voice failed, try fallback
    if (!response.ok) {
      const errorText = await response.text();
      console.warn('Primary voice failed, attempting fallback', { error: errorText });

      elevenLabsVoiceId = voiceMapping['neutral_newsroom'];
      usedFallback = true;

      response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${elevenLabsVoiceId}`, {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': ELEVENLABS_API_KEY,
        },
        body: JSON.stringify({
          text: previewText,
          model_id: 'eleven_monolingual_v1',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          }
        })
      });

      if (!response.ok) {
        const fallbackError = await response.text();
        console.error('preview_audio_failure', { 
          error_code: 'VOICE_UNAVAILABLE', 
          error: fallbackError,
          duration: Date.now() - startTime 
        });
        return Response.json({ 
          error: 'Voice unavailable. Please try again later.',
          error_code: 'VOICE_UNAVAILABLE',
          details: fallbackError
        }, { status: 500 });
      }
    }

    const audioData = await response.arrayBuffer();
    const duration = Date.now() - startTime;

    console.log('preview_audio_success', { 
      duration,
      audio_size: audioData.byteLength,
      used_fallback: usedFallback 
    });

    // Return raw audio data as base64 for in-memory caching
    const base64Audio = btoa(String.fromCharCode(...new Uint8Array(audioData)));

    return Response.json({
      success: true,
      audio_base64: base64Audio,
      audio_size: audioData.byteLength,
      duration_ms: duration,
      used_fallback: usedFallback,
      mime_type: 'audio/mpeg'
    });

  } catch (error) {
    const duration = Date.now() - startTime;
    console.error('preview_audio_failure', { 
      error_code: 'UNKNOWN', 
      error: error.message,
      duration 
    });
    
    return Response.json({ 
      error: error.message,
      error_code: 'UNKNOWN',
      duration_ms: duration
    }, { status: 500 });
  }
});