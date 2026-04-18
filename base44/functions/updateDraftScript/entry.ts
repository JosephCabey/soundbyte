import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import crypto from 'crypto';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
    }

    const { draft_id, script_final_text } = await req.json();

    if (!draft_id || !script_final_text) {
      return Response.json({ ok: false, error: 'MISSING_PARAMS' }, { status: 400 });
    }

    // Validate script length
    if (script_final_text.trim().length < 100) {
      return Response.json({ ok: false, error: 'SCRIPT_TOO_SHORT' }, { status: 400 });
    }

    // Update draft with new script, invalidate preview cache
    const wordCount = script_final_text.split(/\s+/).length;
    await base44.entities.AiByteDraft.update(draft_id, {
      script_final_text,
      word_count: wordCount,
      estimated_seconds: Math.round(wordCount / 2.5),
      tts_preview_url: null,
      preview_audio_hash: null,
      preview_status: 'idle',
    });

    return Response.json({ ok: true, message: 'Script updated' });
  } catch (error) {
    console.error('Error updating draft script:', error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});