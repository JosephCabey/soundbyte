import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();
    
    // Check if this is an entity automation trigger
    if (payload.event && payload.data) {
      const { event, data, old_data } = payload;
      
      // Only proceed if status changed to "script_ready"
      if (data.status === 'script_ready' && old_data?.status !== 'script_ready') {
        const draftId = event.entity_id;
        const draft = data;
        
        return await processAudioGeneration(base44, draftId, draft);
      }
      
      return Response.json({ success: true, message: 'No action needed' });
    }
    
    // Support manual invocation with draftId
    const { draftId } = payload;

    if (!draftId) {
      return Response.json({ error: 'draftId is required' }, { status: 400 });
    }

    // Get the draft
    const draft = await base44.asServiceRole.entities.Draft.get(draftId);
    
    if (!draft) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }
    
    return await processAudioGeneration(base44, draftId, draft);

  } catch (error) {
    console.error('generateDraftAudio error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});

async function processAudioGeneration(base44, draftId, draft) {
  if (!draft.scriptText) {
    return Response.json({ error: 'No script text to convert to audio' }, { status: 400 });
  }

  try {
    const existingLog = draft.generation_log || [];

    // Set status to generating_audio
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'generating_audio',
      generation_log: [
        ...existingLog,
        { timestamp: new Date().toISOString(), step: 'audio', message: 'Starting audio generation' }
      ]
    });

      // Get channel for voice settings
      const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
      const voiceId = channel?.tts_voice_id || 'en-US-Chirp3-HD-Achird';
      const languageCode = channel?.tts_language_code || 'en-US';
      const durationOption = draft.durationOption || 30; // Default to 30s if not specified
      
      // Optimize speaking rate based on duration for natural listening
      let speakingRate = channel?.tts_speaking_rate || 1.0;
      if (durationOption === 15) {
        speakingRate = Math.min(1.4, speakingRate * 1.3); // 30% faster for punchy 15s bytes
      } else if (durationOption === 60) {
        speakingRate = Math.max(0.8, speakingRate * 0.9); // 10% slower for structured 60s micro-podcasts
      }
      // 30s uses default rate for balanced delivery

      // Generate TTS audio using Google Cloud TTS
      const apiKey = Deno.env.get('GOOGLE_TTS_API_KEY');
      if (!apiKey) {
        throw new Error('GOOGLE_TTS_API_KEY not configured');
      }

      const ttsResponse = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { text: draft.scriptText },
            voice: {
              languageCode: languageCode,
              name: voiceId
            },
            audioConfig: {
              audioEncoding: 'MP3',
              speaking_rate: speakingRate,
              pitch: 0.0
            }
          })
        }
      );

      if (!ttsResponse.ok) {
        const error = await ttsResponse.text();
        throw new Error(`TTS API error: ${error}`);
      }

      const ttsData = await ttsResponse.json();
      const audioContent = ttsData.audioContent;

      if (!audioContent) {
        throw new Error('No audio content returned from TTS API');
      }

      // Convert base64 to blob and upload
      const audioBlob = Uint8Array.from(atob(audioContent), c => c.charCodeAt(0));
      const audioFile = new File([audioBlob], `draft-${draftId}.mp3`, { type: 'audio/mpeg' });

      const uploadResult = await base44.asServiceRole.integrations.Core.UploadFile({
        file: audioFile
      });

      const audioUrl = uploadResult.file_url;

      // Save audioUrl, voice metadata, and set status to audio_ready
      const updatedDraft = await base44.asServiceRole.entities.Draft.get(draftId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        audioUrl: audioUrl,
        tts_voice_id: voiceId,
        tts_provider: 'google',
        tts_engine: 'chirp3-hd',
        tts_language_code: languageCode,
        status: 'audio_ready',
        generation_log: [
          ...(updatedDraft.generation_log || []),
          { timestamp: new Date().toISOString(), step: 'audio', message: `Audio generated successfully using ${voiceId}` }
        ]
      });

      return Response.json({
        success: true,
        draftId: draftId,
        audioUrl: audioUrl
      });

    } catch (error) {
      // Set status to failed and save error message
      const updatedDraft = await base44.asServiceRole.entities.Draft.get(draftId);
      await base44.asServiceRole.entities.Draft.update(draftId, {
        status: 'failed',
        errorMessage: `Audio generation failed: ${error.message}`,
        generation_log: [
          ...(updatedDraft.generation_log || []),
          { timestamp: new Date().toISOString(), step: 'audio', message: `Error: ${error.message}` }
        ]
      });

      return Response.json({
        success: false,
        error: error.message
      }, { status: 500 });
    }
}