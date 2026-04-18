import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const key = Deno.env.get('GOOGLE_TTS_API_KEY');
    const { text, voiceName, speakingRate = 1.05, pitch = 0, sampleRateHertz = 24000 } = await req.json();

    if (!key) {
      return Response.json({ ok: false, error: "Missing GOOGLE_TTS_API_KEY" }, { status: 400 });
    }

    if (!text || !text.trim()) {
      return Response.json({ ok: false, error: "Missing text" }, { status: 400 });
    }

    const payload = {
      input: { text },
      voice: {
        languageCode: "en-US",
        name: voiceName || "en-US-Neural2-J",
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate,
        pitch,
        sampleRateHertz,
      },
    };

    const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`;
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    let data;
    try {
      data = await r.json();
    } catch {
      data = {};
    }

    if (!r.ok) {
      return Response.json({
        ok: false,
        error: "Google TTS synth failed",
        status: r.status,
        details: data,
      }, { status: r.status });
    }

    // data.audioContent is base64 MP3
    return Response.json({ ok: true, audioContent: data.audioContent });
  } catch (e) {
    return Response.json({
      ok: false,
      error: "Server error",
      message: e?.message || String(e),
    }, { status: 500 });
  }
});