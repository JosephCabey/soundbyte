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

async function phaseA_GenerateScript(base44, channel, sources) {
  const TOPICS_STR = channel.topics?.join(', ') || 'general news';
  const durationSeconds = channel.default_target_seconds || 30;
  const maxScriptLength = durationSeconds === 15 ? 40 : durationSeconds === 30 ? 85 : 170;
  const MIN_SCRIPT_LENGTH = 900;

  // Get duration-specific guidance
  let durationGuidance = '';
  if (durationSeconds === 15) {
    durationGuidance = 'Keep it punchy and attention-grabbing with high impact per word.';
  } else if (durationSeconds === 30) {
    durationGuidance = 'Make it concise and informative, delivering clear value in minimal time.';
  } else if (durationSeconds === 60) {
    durationGuidance = 'Structure it as a micro-podcast with introduction, main content, and conclusion.';
  } else {
    durationGuidance = 'Maintain clarity and high value density throughout.';
  }

  let prompt = channel.prompt_template || 
    `Generate a ${durationSeconds}-second podcast script (~${maxScriptLength} words max, keep within ${maxScriptLength} words) about ${TOPICS_STR} for the "${channel.display_name}" channel. ${durationGuidance} Maintain clarity and value density. Return ONLY the spoken script text, no titles or labels.`;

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

    const validation = validateScript(scriptText);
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
    throw new Error(`Script generation failed: ${e.message}`);
  }
}

async function phaseB_GenerateImage(base44, draft, channel) {
  // Image generation is optional (soft gate)
  try {
    if (!draft.script_text || draft.script_word_count < MIN_SCRIPT_WORDS) {
      return { skipped: true, reason: 'Script not ready' };
    }

    const scriptSnippet = draft.script_text.substring(0, 800);
    const channelTopics = channel.topics?.join(', ') || 'podcast';

    const promptResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Based on this podcast script excerpt, generate a concise image prompt (max 50 words) for AI cover art generation. Focus on visual elements, colors, and mood. Script: "${scriptSnippet}"`,
      response_json_schema: {
        type: 'object',
        properties: {
          image_prompt: { type: 'string' }
        }
      }
    });

    const basePrompt = promptResponse.image_prompt || `${channelTopics} podcast cover art`;
    const fullPrompt = `${basePrompt}. High quality, 1:1 square format, podcast cover design.`;

    const imageResponse = await base44.asServiceRole.integrations.Core.GenerateImage({
      prompt: fullPrompt,
    });

    if (!imageResponse.url) {
      throw new Error('No image URL returned');
    }

    return {
      success: true,
      imageUrl: imageResponse.url
    };
  } catch (e) {
    console.error('Image generation error:', e);
    return {
      failed: true,
      error: e.message || String(e)
    };
  }
}

async function phaseC_GenerateAudio(base44, draft, channel) {
  // Audio generation is required (hard gate)
  if (draft.script_status !== 'ready' || draft.script_word_count < MIN_SCRIPT_WORDS) {
    return { blocked: true, reason: 'Script not ready' };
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
    const now = new Date();

    // Calculate drafts needed today
    const targetDaily = channel.auto_generate_target_daily || 5;
    const tz = channel.auto_generate_timezone || 'America/Chicago';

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

    // ========== PHASE A: SCRIPT GENERATION (HARD GATE) ==========
    let scriptResult;
    try {
      scriptResult = await phaseA_GenerateScript(base44, channel, sources);
    } catch (scriptErr) {
      // Script failed - create draft in Review Queue with recoverable state
      const failedDraft = await base44.asServiceRole.entities.AiByteDraft.create({
        channel_id: channelId,
        channel_name: channel.display_name,
        title: `${channel.display_name} - Draft ${now.toLocaleTimeString()}`,
        status: 'review',
        generation_source: 'auto-schedule',
        script_status: 'failed',
        script_error: scriptErr.message,
        script_attempts: 1,
        last_script_attempt_at: now.toISOString(),
        generatedAt: now.toISOString(),
      });

      console.error(`Script generation failed for draft ${failedDraft.id}:`, scriptErr.message);

      await base44.entities.AiChannel.update(channelId, {
        auto_generate_last_run_at: now.toISOString(),
        auto_generate_last_status: 'script_failed',
        auto_generate_last_error: scriptErr.message
      });

      return Response.json({
        ok: false,
        status: 'script_failed',
        error: scriptErr.message,
        draftId: failedDraft.id
      });
    }

    // Create draft with script ready (hard gate passed)
    // Resolve source config: use channel defaults if not explicitly set
    const sourceProviderIds = channel.source_provider_ids?.length > 0 
      ? channel.source_provider_ids 
      : ['yahoo_news', 'new_york_times', 'bloomberg']; // System defaults
    
    const draft = await base44.asServiceRole.entities.AiByteDraft.create({
      channel_id: channelId,
      channel_name: channel.display_name,
      title: `${channel.display_name} - Draft ${now.toLocaleTimeString()}`,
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
      durationOption: durationSeconds,
      tts_voice_id: channel.tts_voice_id || 'en-US-Chirp3-HD-Achird',
      speaking_rate: channel.default_speaking_rate || 1.0,
      pitch: channel.default_pitch || 0,
      // Inherit resolved source config
      source_provider_ids: sourceProviderIds,
      max_sources_per_draft: channel.max_sources_per_draft || 5,
      news_recency_hours: channel.news_recency_hours || 24,
      generatedAt: now.toISOString(),
    });

    // ========== PHASE B: IMAGE GENERATION (SOFT GATE) ==========
    // Attempt image async, don't block on failure
    const imageResult = await phaseB_GenerateImage(base44, draft, channel);
    let imageUpdate = {
      image_attempts: 1,
      last_image_attempt_at: now.toISOString(),
    };

    if (imageResult.success) {
      imageUpdate.image_status = 'ready';
      imageUpdate.artwork_url = imageResult.imageUrl;
    } else if (imageResult.failed) {
      imageUpdate.image_status = 'failed';
      imageUpdate.image_error = imageResult.error;
    } else if (imageResult.skipped) {
      // Image skipped, leave status as not_started
    }

    // ========== PHASE C: AUDIO GENERATION (HARD GATE - requires script) ==========
    const audioResult = await phaseC_GenerateAudio(base44, draft, channel);
    let audioUpdate = {
      audio_attempts: 1,
      last_audio_attempt_at: now.toISOString(),
    };

    if (audioResult.success) {
      audioUpdate.audio_status = 'ready';
      audioUpdate.audio_url = audioResult.audioUrl;
    } else if (audioResult.failed) {
      audioUpdate.audio_status = 'failed';
      audioUpdate.audio_error = audioResult.error;
    } else if (audioResult.blocked) {
      // Audio blocked (shouldn't happen if script_status=ready was just set)
      audioUpdate.audio_status = 'not_started';
    }

    // ========== PHASE D: DESTINATION ROUTING ==========
    // Update draft based on completion state
    let finalStatus = 'review'; // Default: Review Queue

    // Only move to 'ready' if BOTH script AND audio are ready
    if (audioUpdate.audio_status === 'ready') {
      finalStatus = channel.auto_generate_add_to === 'auto_publish' ? 'ready' : 'review';
    }

    // Update draft with all phase results
    const finalUpdate = {
      ...imageUpdate,
      ...audioUpdate,
      status: finalStatus,
    };

    await base44.asServiceRole.entities.AiByteDraft.update(draft.id, finalUpdate);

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
      script: { ready: true, wordCount: scriptResult.wordCount },
      image: { ready: imageResult.success, failed: imageResult.failed },
      audio: { ready: audioResult.success, failed: audioResult.failed },
      finalStatus: finalStatus
    });
  } catch (error) {
    console.error('autoGenerateDraftsFullPipeline error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});