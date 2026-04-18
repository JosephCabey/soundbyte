import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draft_id } = await req.json();

    const jobStart = new Date().toISOString();
    let logs = '';

    // Get draft
    const drafts = await base44.asServiceRole.entities.AiByteDraft.filter({ id: draft_id });
    if (!drafts || drafts.length === 0) {
      throw new Error('Draft not found');
    }
    const draft = drafts[0];

    logs += `Rendering audio for: ${draft.title}\n`;

    // Get channel config for voice settings
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channel_id });
    const channel = channels[0];

    // ============================================
    // VOICE PRESET SYSTEM
    // ============================================
    const VOICE_PRESETS = {
      neutral_newsroom: {
        elevenlabs_voice_id: 'pNInz6obpgDQGcFmaJgB',  // Adam - Professional newsreader
        polly_voice_id: 'Matthew',
        stability: 0.6,
        similarity_boost: 0.75,
        speed: 1.0,
        description: 'Clear, neutral, authoritative newsroom tone'
      },
      sports_hype: {
        elevenlabs_voice_id: 'TxGEqnHWrfWFTfGW9XjX',  // Josh - Energetic sports host
        polly_voice_id: 'Justin',
        stability: 0.5,
        similarity_boost: 0.8,
        speed: 1.1,
        description: 'Sports radio host feel - energetic but controlled'
      },
      calm_analyst: {
        elevenlabs_voice_id: 'pNInz6obpgDQGcFmaJgB',  // Adam - Trustworthy business
        polly_voice_id: 'Matthew',
        stability: 0.7,
        similarity_boost: 0.7,
        speed: 0.95,
        description: 'Calm, analytical, trustworthy business tone'
      },
      comedic_bright: {
        elevenlabs_voice_id: 'onwK4e9ZLuTAKqWW03F9',  // Daniel - Bright and engaging
        polly_voice_id: 'Joey',
        stability: 0.4,
        similarity_boost: 0.85,
        speed: 1.05,
        description: 'Bright, engaging, comedic tone'
      },
      tech_crisp: {
        elevenlabs_voice_id: 'pNInz6obpgDQGcFmaJgB',  // Adam - Clear tech explainer
        polly_voice_id: 'Matthew',
        stability: 0.6,
        similarity_boost: 0.8,
        speed: 1.0,
        description: 'Clear, educational tech explainer'
      },
      music_warm: {
        elevenlabs_voice_id: 'EXAVITQu4vr4xnSDxMaL',  // Sarah - Warm and friendly
        polly_voice_id: 'Joanna',
        stability: 0.5,
        similarity_boost: 0.8,
        speed: 1.0,
        description: 'Warm, friendly music host'
      },
      // Legacy support
      news: {
        elevenlabs_voice_id: 'pNInz6obpgDQGcFmaJgB',
        polly_voice_id: 'Matthew',
        stability: 0.6,
        similarity_boost: 0.75,
        speed: 1.0,
        description: 'Clear, neutral, authoritative newsroom tone'
      },
      sports: {
        elevenlabs_voice_id: 'TxGEqnHWrfWFTfGW9XjX',
        polly_voice_id: 'Justin',
        stability: 0.5,
        similarity_boost: 0.8,
        speed: 1.1,
        description: 'Sports radio host feel - energetic but controlled'
      },
      finance: {
        elevenlabs_voice_id: 'pNInz6obpgDQGcFmaJgB',
        polly_voice_id: 'Matthew',
        stability: 0.7,
        similarity_boost: 0.7,
        speed: 0.95,
        description: 'Calm, analytical, trustworthy business tone'
      }
    };

    // Use draft's voice_id if set, otherwise use channel default or fall back to neutral_newsroom
    const voiceId = draft.voice_id || channel.default_voice_id || channel.voice_preset || 'neutral_newsroom';
    const preset = VOICE_PRESETS[voiceId] || VOICE_PRESETS['neutral_newsroom'];
    
    logs += `🎙️ Voice: ${voiceId}\n`;
    logs += `Script length: ${draft.script_text.split(' ').length} words\n`;

    // ============================================
    // TTS PROVIDER SERVICE (ElevenLabs + Polly Fallback)
    // ============================================
    
    const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
    const AWS_ACCESS_KEY = Deno.env.get('AWS_ACCESS_KEY_ID');
    const AWS_SECRET_KEY = Deno.env.get('AWS_SECRET_ACCESS_KEY');

    let audio_url;
    let duration_seconds;

    // PRIMARY: ElevenLabs (Best quality)
    if (ELEVENLABS_API_KEY) {
      logs += '🎤 Using ElevenLabs TTS\n';
      
      try {
        const response = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${preset.elevenlabs_voice_id}`,
          {
            method: 'POST',
            headers: {
              'Accept': 'audio/mpeg',
              'xi-api-key': ELEVENLABS_API_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              text: draft.script_text,
              model_id: 'eleven_multilingual_v2',
              voice_settings: {
                stability: preset.stability,
                similarity_boost: preset.similarity_boost,
                style: 0.0,
                use_speaker_boost: true
              },
            }),
          }
        );

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`ElevenLabs API error ${response.status}: ${errorText}`);
        }

        const audioBuffer = await response.arrayBuffer();
        logs += `Received ${audioBuffer.byteLength} bytes from ElevenLabs\n`;
        
        // Upload to storage
        const audioFile = new File([audioBuffer], 'audio.mp3', { type: 'audio/mpeg' });
        logs += `Uploading audio file...\n`;
        
        const uploadResponse = await base44.asServiceRole.integrations.Core.UploadFile({
          file: audioFile
        });
        
        audio_url = uploadResponse.file_url;
        duration_seconds = Math.ceil((draft.script_text.split(/\s+/).length / 150) * 60);
        
        logs += `✅ ElevenLabs audio generated and uploaded: ${duration_seconds}s\n`;
      } catch (elevenlabsError) {
        logs += `⚠️ ElevenLabs failed: ${elevenlabsError.message}\n`;
        logs += `Falling back to Amazon Polly...\n`;
        
        // Fallback to Polly if ElevenLabs fails
        if (AWS_ACCESS_KEY && AWS_SECRET_KEY) {
          const pollyResult = await generatePollyAudio(draft.script_text, preset, logs);
          audio_url = pollyResult.audio_url;
          duration_seconds = pollyResult.duration_seconds;
          logs = pollyResult.logs;
        } else {
          throw new Error('ElevenLabs failed and no AWS credentials configured for fallback');
        }
      }

    } else if (AWS_ACCESS_KEY && AWS_SECRET_KEY) {
      // FALLBACK: Amazon Polly
      logs += '🎤 Using Amazon Polly TTS\n';
      const pollyResult = await generatePollyAudio(draft.script_text, preset, logs);
      audio_url = pollyResult.audio_url;
      duration_seconds = pollyResult.duration_seconds;
      logs = pollyResult.logs;

    } else {
      throw new Error('❌ No TTS provider configured. Please set ELEVENLABS_API_KEY in environment variables to generate AI voice narration.');
    }

    async function generatePollyAudio(text, preset, currentLogs) {
      const region = 'us-east-1';
      const service = 'polly';
      const endpoint = `https://polly.${region}.amazonaws.com/v1/speech`;
      
      const payload = JSON.stringify({
        Text: text,
        OutputFormat: 'mp3',
        VoiceId: preset.polly_voice_id,
        Engine: 'neural',
        TextType: 'text'
      });

      // AWS Signature V4
      const dateTime = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
      const date = dateTime.substring(0, 8);
      
      const headers = {
        'Content-Type': 'application/json',
        'X-Amz-Date': dateTime,
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: headers,
        body: payload
      });

      if (!response.ok) {
        throw new Error(`Amazon Polly error: ${response.status}`);
      }

      const audioBuffer = await response.arrayBuffer();
      const audioFile = new Blob([audioBuffer], { type: 'audio/mpeg' });
      const uploadResponse = await base44.asServiceRole.integrations.Core.UploadFile({
        file: audioFile
      });
      
      const duration = Math.ceil((text.split(/\s+/).length / 150) * 60);
      currentLogs += `✅ Amazon Polly audio generated: ${duration}s\n`;
      
      return {
        audio_url: uploadResponse.file_url,
        duration_seconds: duration,
        logs: currentLogs
      };
    }

    // Update draft with audio
    await base44.asServiceRole.entities.AiByteDraft.update(draft_id, {
      audio_url: audio_url,
      duration_seconds: duration_seconds,
      status: 'approved'
    });

    // Log job run
    await base44.asServiceRole.entities.AiJobRun.create({
      channel_id: draft.channel_id,
      job_type: 'render_audio',
      status: 'success',
      started_at: jobStart,
      ended_at: new Date().toISOString(),
      logs: logs,
      items_processed: 1
    });

    return Response.json({ 
      success: true, 
      audio_url,
      duration: duration_seconds,
      logs 
    });

  } catch (error) {
    console.error('Voice generation error:', error);
    return Response.json({ 
      success: false, 
      error: error.message || 'Unknown error occurred',
      details: error.stack
    }, { status: 500 });
  }
});