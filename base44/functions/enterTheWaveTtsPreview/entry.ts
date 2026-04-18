/**
 * Enter the Wave TTS Preview - Uses fetch to call generateGoogleTtsAudioUrl
 */
Deno.serve(async (req) => {
  try {
    const body = await req.json();
    const { text, voiceId, speakingRate = 1.0, pitch = 0, dryRun = false } = body;

    if (dryRun) {
      return Response.json({ ok: true, audioUrl: null });
    }

    // Get the function endpoint and call it directly
    const appId = Deno.env.get('BASE44_APP_ID');
    if (!appId) throw new Error('BASE44_APP_ID not set');

    const functionUrl = `https://base44.app/api/apps/${appId}/functions/generateGoogleTtsAudioUrl`;
    
    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': req.headers.get('authorization') || '',
      },
      body: JSON.stringify({
        text,
        voiceId: voiceId || 'en-US-Chirp3-HD-Achird',
        controls: { speakingRate, pitch },
        encoding: 'MP3',
      }),
    });

    const result = await response.json();
    return Response.json(result);
  } catch (error) {
    console.error('Error:', error.message);
    return Response.json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: error.message,
    }, { status: 500 });
  }
});