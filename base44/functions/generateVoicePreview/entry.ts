import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { script_text, voice_id, target_seconds } = await req.json();

    if (!script_text) {
      return Response.json({ 
        success: false,
        error: 'Script text is required' 
      }, { status: 400 });
    }

    const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
    
    if (!ELEVENLABS_API_KEY) {
      return Response.json({ 
        success: false,
        error: 'TTS service not configured. Contact admin.' 
      }, { status: 500 });
    }

    // Map voice IDs to ElevenLabs voices
    const voiceMap = {
      'neutral_newsroom': 'pNInz6obpgDQGcFmaJgB',
      'sports_announcer': 'TxGEqnHWrfWFTfGW9XjX',
      'finance_analyst': 'pNInz6obpgDQGcFmaJgB',
      'tech_explainer': 'pNInz6obpgDQGcFmaJgB',
      'casual_host': 'TxGEqnHWrfWFTfGW9XjX',
      'comedy_voice': 'TxGEqnHWrfWFTfGW9XjX'
    };

    const elevenlabsVoiceId = voiceMap[voice_id] || voiceMap['neutral_newsroom'];

    // Calculate metadata
    const wordCount = script_text.split(/\s+/).length;
    const estimatedSeconds = Math.round(wordCount / 2.5);

    console.log(`[Voice Preview] User: ${user.email}`);
    console.log(`[Voice Preview] Voice: ${voice_id} → ${elevenlabsVoiceId}`);
    console.log(`[Voice Preview] Word count: ${wordCount}`);
    console.log(`[Voice Preview] Estimated: ${estimatedSeconds}s, Target: ${target_seconds}s`);

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${elevenlabsVoiceId}`,
      {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'xi-api-key': ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: script_text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: 0.6,
            similarity_boost: 0.75,
            style: 0.0,
            use_speaker_boost: true
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Voice Preview] ElevenLabs error ${response.status}:`, errorText);
      return Response.json({ 
        success: false,
        error: `TTS generation failed: ${response.status}` 
      }, { status: 500 });
    }

    const audioBuffer = await response.arrayBuffer();
    console.log(`[Voice Preview] Generated ${audioBuffer.byteLength} bytes`);
    
    const audioFile = new File([audioBuffer], 'preview.mp3', { type: 'audio/mpeg' });
    
    const uploadResponse = await base44.asServiceRole.integrations.Core.UploadFile({
      file: audioFile
    });

    console.log(`[Voice Preview] ✅ Preview uploaded: ${uploadResponse.file_url}`);

    return Response.json({ 
      success: true,
      audio_url: uploadResponse.file_url,
      word_count: wordCount,
      estimated_seconds: estimatedSeconds
    });

  } catch (error) {
    console.error('[Voice Preview] Fatal error:', error);
    return Response.json({ 
      success: false, 
      error: error.message || 'Preview generation failed. Try again.'
    }, { status: 500 });
  }
});