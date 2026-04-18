import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Cache TTL: 24 hours
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function fetchGoogleVoices(languageCode = 'en-US') {
  const googleApiKey = Deno.env.get('GOOGLE_API_KEY');
  
  if (!googleApiKey) {
    console.warn('[listChirp3Voices] GOOGLE_API_KEY not configured');
    return null;
  }

  try {
    const url = `https://texttospeech.googleapis.com/v1/voices?language_code=${languageCode}&key=${googleApiKey}`;
    const response = await fetch(url);

    if (!response.ok) {
      console.error('[listChirp3Voices] Google API error:', response.status, response.statusText);
      return null;
    }

    const data = await response.json();
    const allVoices = data.voices || [];

    // Filter to Chirp 3 voices (Chirp-HD family)
    const chirp3Voices = allVoices
      .filter(voice => voice.name && voice.name.includes('Chirp-HD'))
      .map(voice => ({
        voice_id: voice.name,
        display_name: voice.name
          .replace(/-Chirp-HD-/g, ' - ')
          .replace(/-/g, ' '),
        gender: voice.ssmlGender || 'NEUTRAL',
        language_codes: voice.languageCodes || [languageCode],
      }));

    console.log('[listChirp3Voices] Found', chirp3Voices.length, 'Chirp 3 voices');
    return chirp3Voices;
  } catch (error) {
    console.error('[listChirp3Voices] Fetch error:', error.message);
    return null;
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    const languageCode = url.searchParams.get('language_code') || 'en-US';

    console.log('[listChirp3Voices] Request received', { languageCode });

    // Check cache
    try {
      const cached = await base44.entities.VoiceCache.filter({
        provider: 'google_tts',
        language_code: languageCode,
      });

      if (cached && cached.length > 0) {
        const cacheEntry = cached[0];
        const cacheAge = new Date() - new Date(cacheEntry.cached_at);

        if (cacheAge < CACHE_TTL_MS) {
          console.log('[listChirp3Voices] Returning cached voices', { age_ms: cacheAge });
          return Response.json({
            ok: true,
            voices: cacheEntry.voices_json,
            source: 'cache',
            cached_at: cacheEntry.cached_at,
          });
        } else {
          console.log('[listChirp3Voices] Cache expired, fetching fresh');
        }
      }
    } catch (cacheError) {
      console.warn('[listChirp3Voices] Cache lookup failed:', cacheError.message);
    }

    // Fetch fresh voices from Google
    const voices = await fetchGoogleVoices(languageCode);

    if (!voices || voices.length === 0) {
      return Response.json({
        ok: false,
        error: 'Failed to fetch voices from Google',
        details: 'Check GOOGLE_API_KEY configuration',
      }, { status: 500 });
    }

    // Save to cache
    try {
      // Delete old cache entry if exists
      const oldCache = await base44.entities.VoiceCache.filter({
        provider: 'google_tts',
        language_code: languageCode,
      });
      if (oldCache && oldCache.length > 0) {
        await base44.entities.VoiceCache.delete(oldCache[0].id);
      }

      // Create new cache entry
      await base44.entities.VoiceCache.create({
        provider: 'google_tts',
        language_code: languageCode,
        voices_json: voices,
        cached_at: new Date().toISOString(),
      });

      console.log('[listChirp3Voices] Cached', voices.length, 'voices');
    } catch (cacheError) {
      console.warn('[listChirp3Voices] Failed to cache voices:', cacheError.message);
    }

    return Response.json({
      ok: true,
      voices: voices,
      source: 'google',
      fetched_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[listChirp3Voices] Error:', error.message);
    return Response.json({
      ok: false,
      error: 'Failed to list voices',
      details: error.message,
    }, { status: 500 });
  }
});