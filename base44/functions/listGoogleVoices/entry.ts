import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const key = Deno.env.get('GOOGLE_TTS_API_KEY');
    
    if (!key) {
      return Response.json({
        ok: false,
        error: "Missing GOOGLE_TTS_API_KEY env var",
      }, { status: 400 });
    }

    const url = `https://texttospeech.googleapis.com/v1/voices?key=${encodeURIComponent(key)}`;
    const r = await fetch(url, { method: "GET" });

    let data;
    try {
      data = await r.json();
    } catch {
      const text = await r.text();
      data = { raw: text };
    }

    if (!r.ok) {
      return Response.json({
        ok: false,
        error: "Google TTS voices fetch failed",
        status: r.status,
        details: data,
      }, { status: r.status });
    }

    // Normalize into what the UI dropdown wants
    const voices = (data.voices || [])
      .map(v => ({
        id: v.name,                 // "Achernar" or "en-US-Neural2-J"
        name: v.name,
        languageCodes: v.languageCodes || [],
        ssmlGender: v.ssmlGender || "SSML_VOICE_GENDER_UNSPECIFIED",
        sampleRateHz: v.naturalSampleRateHertz || 24000,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return Response.json({ ok: true, voices });
  } catch (e) {
    return Response.json({
      ok: false,
      error: "Unexpected server error",
      message: e?.message || String(e),
    }, { status: 500 });
  }
});