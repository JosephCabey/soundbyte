/**
 * Shared helper to synthesize audio using Google TTS
 * Used by both preview and generate functions
 * 
 * Returns: { audioContent: base64 }
 */

const GOOGLE_TTS_API_KEY = Deno.env.get('GOOGLE_TTS_API_KEY');

export async function synthesizeGoogleTTS(text, ttsConfig) {
  if (!GOOGLE_TTS_API_KEY) {
    throw new Error('GOOGLE_TTS_API_KEY not configured');
  }

  // Normalize and validate text
  let normalizedText = (text || '').trim();

  if (!normalizedText) {
    throw new Error('EMPTY_TEXT: Script is empty');
  }

  // Google TTS API limit is 5000 characters per request
  // Split text into chunks and synthesize separately
  const MAX_CHARS = 5000;
  const chunks = [];

  if (normalizedText.length <= MAX_CHARS) {
    chunks.push(normalizedText);
  } else {
    // Split by sentences to preserve natural breaks
    const sentences = normalizedText.match(/[^.!?]+[.!?]+/g) || [normalizedText];
    let currentChunk = '';

    for (const sentence of sentences) {
      if ((currentChunk + sentence).length > MAX_CHARS) {
        if (currentChunk) chunks.push(currentChunk.trim());
        currentChunk = sentence;
      } else {
        currentChunk += sentence;
      }
    }
    if (currentChunk) chunks.push(currentChunk.trim());
  }

  // Synthesize each chunk and collect audio
  const audioChunks = [];

  for (const chunk of chunks) {
    const payload = {
      input: {
        text: chunk,
      },
      voice: {
        languageCode: ttsConfig.language_code || 'en-US',
        name: ttsConfig.voice_name || 'en-US-Chirp3-HD-Achird',
      },
      audioConfig: {
        audioEncoding: ttsConfig.audio_encoding || 'MP3',
        speakingRate: ttsConfig.speaking_rate || 1.0,
        pitch: ttsConfig.pitch || 0.0,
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

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[synthesizeGoogleTTS] Google TTS error:', {
        status: response.status,
        error: errorText,
      });
      throw new Error(
        `Google TTS failed: ${response.status} - ${errorText.substring(0, 200)}`
      );
    }

    const result = await response.json();
    if (!result.audioContent) {
      throw new Error('No audioContent returned from Google TTS');
    }

    audioChunks.push(result.audioContent);
  }

  // For single chunk, return directly
  if (audioChunks.length === 1) {
    return {
      audioContent: audioChunks[0],
    };
  }

  // For multiple chunks, decode from base64, merge binary, re-encode
  const { encode } = await import('https://deno.land/std@0.208.0/encoding/base64.ts');
  
  const binaryChunks = audioChunks.map(chunk => {
    const decoded = new Uint8Array(globalThis.atob(chunk).split('').map(c => c.charCodeAt(0)));
    return decoded;
  });

  // Calculate total length
  const totalLength = binaryChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(totalLength);

  // Concatenate all chunks
  let offset = 0;
  for (const chunk of binaryChunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Convert back to base64 using standard conversion
  const mergedBinaryString = String.fromCharCode(...merged);
  const mergedAudioContent = globalThis.btoa(mergedBinaryString);

  return {
    audioContent: mergedAudioContent,
  };
}