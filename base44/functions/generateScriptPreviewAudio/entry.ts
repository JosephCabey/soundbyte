import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Compute deterministic hash for preview
function computePreviewHash(scriptText, voiceId, speakingRate, pitch) {
  const input = `${scriptText}::${voiceId}::${speakingRate}::${pitch}`;
  return btoa(input).substring(0, 32);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { draftId } = await req.json();

    if (!draftId) {
      return Response.json({ error: 'draftId is required' }, { status: 400 });
    }

    // Fetch draft
    const drafts = await base44.asServiceRole.entities.AiByteDraft.filter({ id: draftId });
    const draft = drafts[0];

    if (!draft) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }

    const { script_text, voice_id, speaking_rate, pitch } = draft;

    // Compute current hash
    const currentHash = computePreviewHash(
      script_text || '', 
      voice_id || 'neutral_newsroom', 
      speaking_rate || 1.0, 
      pitch || 0.0
    );

    // Check if existing preview matches
    if (draft.tts_preview_url && draft.preview_audio_hash === currentHash && draft.preview_status === 'ready') {
      return Response.json({
        success: true,
        previewAudioUrl: draft.tts_preview_url,
        previewAudioDurationSec: draft.preview_audio_duration_sec || 0,
        cached: true,
      });
    }

    // Set status to generating
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      preview_status: 'generating'
    });

    // Truncate script to ~10 seconds (approx 25 words)
    const words = script_text.split(/\s+/);
    const previewText = words.slice(0, 25).join(' ') + (words.length > 25 ? '...' : '');

    // Generate audio via ElevenLabs
    const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
    if (!ELEVENLABS_API_KEY) {
      throw new Error('ELEVENLABS_API_KEY not configured');
    }

    // Map voice_id to ElevenLabs voice (use real voice IDs)
    const voiceMapping = {
      'neutral_newsroom': 'JBFqnCBsd6RMkjVDRZzb', // George
      'sports_hype': 'EXAVITQu4vr4xnSDxMaL', // Bella
      'calm_analyst': '21m00Tcm4TlvDq8ikWAM', // Rachel
      'comedic_bright': 'TxGEqnHWrfWFTfGW9XjX', // Josh
      'tech_crisp': 'pNInz6obpgDQGcFmaJgB', // Adam
      'music_warm': 'VR6AewLTigWG4xSOukaG', // Arnold
    };

    const elevenLabsVoiceId = voiceMapping[voice_id] || voiceMapping['neutral_newsroom'];

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${elevenLabsVoiceId}`, {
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
          speaking_rate: speaking_rate || 1.0,
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('ElevenLabs error:', errorText);
      await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
        preview_status: 'error'
      });
      return Response.json({ error: 'Failed to generate preview audio' }, { status: 500 });
    }

    const audioData = await response.arrayBuffer();

    // Upload to storage
    const fileName = `preview_${draftId}_${Date.now()}.mp3`;
    const blob = new Blob([audioData], { type: 'audio/mpeg' });
    const file = new File([blob], fileName, { type: 'audio/mpeg' });

    const uploadResult = await base44.asServiceRole.integrations.Core.UploadFile({ file });
    const previewAudioUrl = uploadResult.file_url;

    // Estimate duration (rough: 2.5 words per second)
    const estimatedDuration = Math.ceil(previewText.split(/\s+/).length / 2.5);

    // Update draft with preview
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      tts_preview_url: previewAudioUrl,
      preview_audio_hash: currentHash,
      preview_status: 'ready',
      preview_audio_duration_sec: estimatedDuration,
    });

    return Response.json({
      success: true,
      previewAudioUrl,
      previewAudioDurationSec: estimatedDuration,
      cached: false,
    });

  } catch (error) {
    console.error('generateScriptPreviewAudio error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});