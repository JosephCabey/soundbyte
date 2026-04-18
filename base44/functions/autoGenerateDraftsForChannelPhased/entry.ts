import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const MIN_SCRIPT_WORDS = 80;
const PLACEHOLDER_PATTERNS = ['TBD', '—', '...', '[pending', '(pending', 'to be determined'];

function isPlaceholderText(text) {
  if (!text) return true;
  const lower = text.toLowerCase().trim();
  return PLACEHOLDER_PATTERNS.some(p => lower.includes(p.toLowerCase()));
}

function validateScript(text) {
  if (!text || typeof text !== 'string') {
    return { valid: false, error: 'Script is empty' };
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'Script is empty' };
  }

  if (isPlaceholderText(trimmed)) {
    return { valid: false, error: 'Script contains only placeholder text' };
  }

  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount < MIN_SCRIPT_WORDS) {
    return { valid: false, error: `Script too short (${wordCount} words, minimum ${MIN_SCRIPT_WORDS})` };
  }

  return { valid: true, wordCount };
}

async function generateScriptPhaseA(base44, channel, sources) {
  const TOPICS_STR = channel.topics?.join(', ') || 'general news';
  const SCRIPT_LENGTH_MINUTES = channel.default_target_seconds ? Math.round(channel.default_target_seconds / 60) : 2;
  const MIN_SCRIPT_LENGTH = 900;

  let prompt = channel.prompt_template || 
    `Generate a natural, engaging podcast script (about ${SCRIPT_LENGTH_MINUTES} minutes, ~${MIN_SCRIPT_LENGTH}-1500 words) about ${TOPICS_STR} for the "${channel.display_name}" channel.`;

  if (sources && sources.length > 0) {
    const sourceSummary = sources.slice(0, 3).map(s => `"${s.title}"`).join(', ');
    prompt += ` Use these recent sources as inspiration: ${sourceSummary}. Make it timely and reference current events.`;
  } else {
    prompt += ` Create an evergreen, engaging script that feels fresh and relevant.`;
  }

  prompt += ` Return ONLY the spoken script text, no titles or labels.`;

  try {
    const scriptResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          script: { type: 'string' }
        }
      }
    });

    let scriptText = scriptResponse.script?.trim() || '';

    // Validate initial response
    let validation = validateScript(scriptText);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    return {
      script: scriptText,
      wordCount: validation.wordCount,
      prompt: prompt
    };
  } catch (e) {
    console.error('Script generation error:', e);
    throw {
      phase: 'script',
      error: e.message,
      details: e.toString()
    };
  }
}

async function generateAudioPhaseB(base44, draft, channel) {
  if (draft.script_status !== 'ready' || draft.script_word_count < MIN_SCRIPT_WORDS) {
    return { skipped: true, reason: 'Script not ready' };
  }

  try {
    const response = await base44.asServiceRole.functions.invoke('generateDraftAudio', {
      draft_id: draft.id,
    });

    if (!response.data?.ok) {
      throw new Error(response.data?.error || 'Audio generation failed');
    }

    return { success: true, audioUrl: response.data.audio_url };
  } catch (e) {
    console.error('Audio generation error:', e);
    return {
      failed: true,
      error: e.message || String(e)
    };
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user?.role || user.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { channelId } = await req.json();
    if (!channelId) {
      return Response.json({ error: 'channelId required' }, { status: 400 });
    }

    const channels = await base44.entities.AiChannel.filter({ id: channelId });
    if (!channels || channels.length === 0) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const channel = channels[0];

    // Calculate drafts needed today
    const targetDaily = channel.auto_generate_target_daily || 5;
    const tz = channel.auto_generate_timezone || 'America/Chicago';

    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = formatter.formatToParts(now);
    const timeParts = {};
    parts.forEach(part => {
      timeParts[part.type] = part.value;
    });

    const todayStart = new Date(`${timeParts.year}-${timeParts.month}-${timeParts.day}T00:00:00Z`);
    const offset = now - new Date(now.toLocaleString('en-US', { timeZone: tz }));
    const todayStartLocal = new Date(todayStart.getTime() - offset);
    const todayEndLocal = new Date(todayStartLocal.getTime() + 24 * 60 * 60000);

    const existingDrafts = await base44.entities.AiByteDraft.filter({
      channel_id: channelId
    });

    const draftsToday = existingDrafts.filter(d => {
      const createdDate = new Date(d.created_date);
      return createdDate >= todayStartLocal && createdDate < todayEndLocal && d.status !== 'deleted';
    }).length;

    const dueCount = Math.max(0, targetDaily - draftsToday);

    if (dueCount <= 0) {
      await base44.entities.AiChannel.update(channelId, {
        auto_generate_last_run_at: now.toISOString(),
        auto_generate_last_status: 'no-op'
      });

      return Response.json({
        ok: true,
        status: 'no-op',
        reason: 'Target already met'
      });
    }

    // Fetch sources
    let sources = [];
    try {
      const newsResponse = await base44.asServiceRole.functions.invoke('fetchNewsForChannel', {
        channel_id: channelId,
      });
      sources = newsResponse.data?.sources || [];
    } catch (e) {
      console.warn('Failed to fetch sources:', e);
    }

    // PHASE A: Script Generation
    let scriptResult;
    try {
      scriptResult = await generateScriptPhaseA(base44, channel, sources);
    } catch (scriptErr) {
      // Create draft in review with script failure
      const failedDraft = await base44.asServiceRole.entities.AiByteDraft.create({
        channel_id: channelId,
        channel_name: channel.display_name,
        title: `${channel.display_name} - ${now.toLocaleTimeString()}`,
        status: 'review',
        generation_source: 'auto-schedule',
        script_status: 'failed',
        script_error: scriptErr.error || String(scriptErr),
        script_attempts: 1,
        last_script_attempt_at: now.toISOString(),
        generatedAt: now.toISOString(),
      });

      console.error(`Script generation failed for draft ${failedDraft.id}:`, scriptErr);

      await base44.entities.AiChannel.update(channelId, {
        auto_generate_last_run_at: now.toISOString(),
        auto_generate_last_status: 'failed',
        auto_generate_last_error: scriptErr.error || 'Script generation failed'
      });

      return Response.json({
        ok: false,
        status: 'failed',
        phase: 'script',
        error: scriptErr.error,
        draftId: failedDraft.id
      });
    }

    // Create draft with script ready
    const draft = await base44.asServiceRole.entities.AiByteDraft.create({
      channel_id: channelId,
      channel_name: channel.display_name,
      title: `${channel.display_name} - ${now.toLocaleTimeString()}`,
      script_generated_text: scriptResult.script,
      script_final_text: scriptResult.script,
      script_text: scriptResult.script,
      prompt_used: scriptResult.prompt,
      sources_used: sources?.map(s => s.url) || [],
      status: 'review',
      generation_source: 'auto-schedule',
      script_status: 'ready',
      script_word_count: scriptResult.wordCount,
      script_attempts: 1,
      last_script_attempt_at: now.toISOString(),
      tts_voice_id: channel.tts_voice_id || 'en-US-Chirp3-HD-Achird',
      speaking_rate: channel.default_speaking_rate || 1.0,
      pitch: channel.default_pitch || 0,
      generatedAt: now.toISOString(),
    });

    // PHASE B: Audio Generation (async, non-blocking)
    // Only attempt if script is ready and we're not in "review queue only" mode
    if (channel.auto_generate_add_to !== 'review_queue') {
      try {
        const audioResult = await generateAudioPhaseB(base44, draft, channel);
        if (audioResult.failed) {
          // Update draft with audio error but keep it in review
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            audio_status: 'failed',
            audio_error: audioResult.error,
            audio_attempts: 1,
            last_audio_attempt_at: now.toISOString(),
          });
        } else if (audioResult.success) {
          // Update draft as ready only if both script and audio succeed
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            audio_url: audioResult.audioUrl,
            audio_status: 'ready',
            audio_attempts: 1,
            audio_generated_at: now.toISOString(),
            status: channel.auto_generate_add_to === 'auto_publish' ? 'ready' : 'review',
          });
        }
      } catch (audioErr) {
        console.error(`Audio generation error for draft ${draft.id}:`, audioErr);
      }
    }

    // Update channel
    await base44.entities.AiChannel.update(channelId, {
      auto_generate_last_run_at: now.toISOString(),
      auto_generate_last_status: 'success',
      auto_generate_last_error: null
    });

    return Response.json({
      ok: true,
      status: 'success',
      draftId: draft.id,
      scriptReady: true,
      wordCount: scriptResult.wordCount
    });
  } catch (error) {
    console.error('autoGenerateDraftsForChannelPhased error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});