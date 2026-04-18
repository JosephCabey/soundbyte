import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Pre-approved demo voices (Chirp3-HD)
const DEMO_VOICES = [
  'en-US-Chirp3-HD-Achird',
  'en-US-Chirp3-HD-Achirc',
  'en-US-Chirp3-HD-Achire',
];

// Fallback pre-recorded demo audio URL
const FALLBACK_DEMO_AUDIO = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/demo-audio.mp3';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body for returning user context
    const body = await req.json().catch(() => ({}));
    const isReturningUser = body.isReturningUser || false;
    const userName = body.userName || null;

    // 1. Generate demo script via AI
    let prompt = `Write a confident, minimal 10-second intro for SoundByte.
        Tone: premium, inspiring, clear.
        Keep under 40 words.
        Only output the script text, nothing else.`;

    if (isReturningUser) {
      if (userName) {
        prompt = `Write a short, confident welcome back message for a SoundByte creator named ${userName}.
        Keep it personal, energetic, and under 12 seconds (~40 words).
        Example tone: "Welcome back, ${userName}. Ready to drop your next wave?"
        Only output the script text, nothing else.`;
      } else {
        prompt = `Write a short, confident welcome back message for a SoundByte creator.
        Keep it personal, energetic, and under 12 seconds (~40 words).
        Example tone: "Welcome back. Ready to drop your next wave?"
        Only output the script text, nothing else.`;
      }
    }

    const scriptResponse = await base44.integrations.Core.InvokeLLM({
      prompt: prompt,
      response_json_schema: null,
    });

    const script = typeof scriptResponse === 'string' ? scriptResponse.trim() : scriptResponse;

    if (!script || script.length === 0) {
      console.warn('❌ Empty script generated, using fallback');
      return Response.json({
        ok: true,
        audioUrl: FALLBACK_DEMO_AUDIO,
        provider: 'google',
        message: 'Using fallback audio due to empty script',
      });
    }

    // 2. Pick random voice from pre-approved list
    const selectedVoice = DEMO_VOICES[Math.floor(Math.random() * DEMO_VOICES.length)];

    // 3. Generate audio using Google TTS
    const ttsKey = Deno.env.get('GOOGLE_TTS_API_KEY');
    if (!ttsKey) {
      console.warn('❌ TTS API key missing, using fallback');
      return Response.json({
        ok: true,
        audioUrl: FALLBACK_DEMO_AUDIO,
        provider: 'google',
        message: 'Using fallback audio due to missing API key',
      });
    }

    const ttsResponse = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: script },
        voice: {
          languageCode: 'en-US',
          name: selectedVoice,
        },
        audioConfig: {
          audioEncoding: 'MP3',
          pitch: 0,
          speakingRate: 1.0,
        },
      }),
    });

    if (!ttsResponse.ok) {
      console.warn('❌ TTS API failed:', ttsResponse.status, await ttsResponse.text());
      return Response.json({
        ok: true,
        audioUrl: FALLBACK_DEMO_AUDIO,
        provider: 'google',
        message: 'Using fallback audio due to TTS API error',
      });
    }

    const ttsData = await ttsResponse.json();
    const audioContent = ttsData.audioContent;

    if (!audioContent) {
      console.warn('❌ No audio content from TTS, using fallback');
      return Response.json({
        ok: true,
        audioUrl: FALLBACK_DEMO_AUDIO,
        provider: 'google',
        message: 'Using fallback audio due to missing audio content',
      });
    }

    // 4. Convert base64 to blob and upload to temporary storage
    const binaryString = atob(audioContent);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'audio/mpeg' });

    // Upload to temporary file storage
    const uploadResponse = await base44.integrations.Core.UploadFile({
      file: blob,
    });

    if (!uploadResponse.file_url) {
      console.warn('❌ File upload failed, using fallback');
      return Response.json({
        ok: true,
        audioUrl: FALLBACK_DEMO_AUDIO,
        provider: 'google',
        message: 'Using fallback audio due to upload error',
      });
    }

    console.log('✅ Demo audio generated:', uploadResponse.file_url);

    return Response.json({
      ok: true,
      audioUrl: uploadResponse.file_url,
      voiceId: selectedVoice,
      provider: 'google',
    });
  } catch (error) {
    console.error('❌ Demo generation error:', error.message);
    return Response.json({
      ok: true,
      audioUrl: FALLBACK_DEMO_AUDIO,
      provider: 'google',
      message: error.message,
    });
  }
});