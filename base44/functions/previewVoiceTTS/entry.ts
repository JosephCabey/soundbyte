import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const {
      script_text,
      voice_name = 'en-US-Chirp3-HD-Achird',
      language_code = 'en-US',
      speaking_rate = 1.0,
      pitch = 0,
      audio_encoding = 'MP3'
    } = await req.json();

    // Validate input
    if (!script_text || script_text.trim().length === 0) {
      return Response.json({
        ok: false,
        errorCode: 'EMPTY_SCRIPT',
        message: 'No script text provided',
        provider: 'google',
      }, { status: 400 });
    }

    const totalChars = script_text.length;
    console.log(`[previewVoiceTTS] Received script: ${totalChars} chars`, {
      first_100: script_text.substring(0, 100),
      last_100: script_text.substring(Math.max(0, totalChars - 100)),
    });

    // Normalize text: convert Windows newlines, clean up extra whitespace
    let normalized = script_text
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')  // Collapse multiple newlines to double newline
      .trim();

    // Chunk text safely at ~4500 chars on sentence boundaries
    const chunks = chunkText(normalized, 4500);
    console.log(`[previewVoiceTTS] Split into ${chunks.length} chunks`);

    // Get API key
    const apiKey = Deno.env.get('GOOGLE_API_KEY');
    if (!apiKey) {
      console.error('[previewVoiceTTS] Missing GOOGLE_API_KEY');
      return Response.json({
        ok: false,
        errorCode: 'CONFIG_ERROR',
        message: 'TTS service not configured',
        provider: 'google',
      }, { status: 500 });
    }

    // Synthesize each chunk
    const audioChunks = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      console.log(`[previewVoiceTTS] Processing chunk ${i + 1}/${chunks.length}`, {
        char_count: chunk.length,
        first_80_chars: chunk.substring(0, 80),
        last_80_chars: chunk.substring(Math.max(0, chunk.length - 80)),
      });

      try {
        const payload = {
          input: { text: chunk },
          voice: {
            languageCode: language_code,
            name: voice_name,
          },
          audioConfig: {
            audioEncoding: audio_encoding,
            speakingRate: speaking_rate,
            pitch: pitch,
          },
        };

        const response = await fetch(
          `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );

        if (!response.ok) {
          const error = await response.json();
          console.error(`[previewVoiceTTS] Chunk ${i} TTS error:`, error);
          return Response.json({
            ok: false,
            errorCode: 'TTS_CHUNK_ERROR',
            message: `TTS failed on chunk ${i + 1}`,
            provider: 'google',
            voiceId: voice_name,
          }, { status: 500 });
        }

        const data = await response.json();
        console.log(`[previewVoiceTTS] Chunk ${i} TTS response:`, {
          audio_base64_length: data.audioContent?.length || 0,
          char_count: chunk.length,
        });

        audioChunks.push({
          index: i,
          audio_base64: data.audioContent,
          char_count: chunk.length,
        });
      } catch (error) {
        console.error(`[previewVoiceTTS] Chunk ${i} request error:`, error.message);
        return Response.json({
          ok: false,
          errorCode: 'CHUNK_REQUEST_ERROR',
          message: `Failed to synthesize chunk ${i + 1}`,
          provider: 'google',
          voiceId: voice_name,
        }, { status: 500 });
      }
    }

    // Calculate total chars that were synthesized
    const receivedChars = audioChunks.reduce((sum, chunk) => sum + chunk.char_count, 0);

    console.log(`[previewVoiceTTS] Successfully generated ${audioChunks.length} audio chunks (${receivedChars}/${totalChars} chars)`);

    // Note: previewVoiceTTS returns chunks for client-side assembly, not a single audioUrl
    // This is intentional as it supports long-form text beyond single-pass TTS limits
    return Response.json({
      ok: true,
      chunks: audioChunks,
      total_chars: totalChars,
      received_chars: receivedChars,
      chunk_count: audioChunks.length,
      provider: 'google',
      voiceId: voice_name,
    });
  } catch (error) {
    console.error('[previewVoiceTTS] Unexpected error:', error.message);
    return Response.json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'Internal server error',
      provider: 'google',
    }, { status: 500 });
  }
});

// Helper: Split text on sentence boundaries, with hard-split fallback
// Preserves all text, no truncation
function chunkText(text, maxChars) {
  if (text.length <= maxChars) {
    return [text];
  }

  const chunks = [];
  let current = '';

  // Split by sentences first (., ?, !, \n\n)
  // This regex splits AFTER punctuation/newlines while preserving them
  const sentences = text.split(/(?<=[.!?\n])\s+/);

  for (const sentence of sentences) {
    if (!sentence) continue;  // Keep empty strings for now to track structure

    const withSpace = current ? current + ' ' + sentence : sentence;
    
    if (withSpace.length <= maxChars) {
      current = withSpace;
    } else {
      // Current chunk is at limit, push it
      if (current) {
        chunks.push(current);
      }

      // If single sentence exceeds limit, hard-split it
      if (sentence.length > maxChars) {
        let offset = 0;
        while (offset < sentence.length) {
          chunks.push(sentence.substring(offset, offset + maxChars));
          offset += maxChars;
        }
        current = '';
      } else {
        current = sentence;
      }
    }
  }

  // Push any remaining text
  if (current) {
    chunks.push(current);
  }

  // Validate we didn't lose text
  const totalOriginal = text.length;
  const totalChunked = chunks.join('').length;
  if (totalChunked < totalOriginal) {
    console.warn(`[chunkText] Text loss detected: ${totalOriginal} chars → ${totalChunked} chars`);
  }

  return chunks;
}