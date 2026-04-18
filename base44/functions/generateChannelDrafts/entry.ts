import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

async function generateScriptForDraft(base44, channel, sources, draftIndex, scheduledFor) {
  const MIN_SCRIPT_LENGTH = 900;
  const TOPICS_STR = channel.topics?.join(', ') || 'general news';
  const SCRIPT_LENGTH_MINUTES = channel.default_target_seconds ? Math.round(channel.default_target_seconds / 60) : 2;

  // Build prompt snapshot
  let prompt = channel.prompt_template || 
    `Generate a natural, engaging podcast script (about ${SCRIPT_LENGTH_MINUTES} minutes, ~${MIN_SCRIPT_LENGTH}-1500 words) about ${TOPICS_STR} for the "${channel.display_name}" channel.`;

  let generationMode = 'fallback';
  let sourcesCount = 0;

  if (sources && sources.length > 0) {
    generationMode = 'news';
    sourcesCount = sources.length;
    const sourceSummary = sources.slice(0, 3).map(s => `"${s.title}"`).join(', ');
    prompt += ` Use these recent sources as inspiration: ${sourceSummary}. Make it timely and reference current events.`;
  } else {
    prompt += ` Create an evergreen, engaging script that feels fresh and relevant.`;
  }

  prompt += ` Return ONLY the spoken script text, no titles or labels.`;

  // Generate script
  let scriptText;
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

    scriptText = scriptResponse.script?.trim() || '';

    // Check minimum length
    if (scriptText.length < MIN_SCRIPT_LENGTH) {
      console.warn(`Script too short (${scriptText.length} chars), regenerating with longer request...`);
      const retryResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: prompt + ` Make sure the script is at least ${MIN_SCRIPT_LENGTH} words long, detailed and comprehensive.`,
        response_json_schema: {
          type: 'object',
          properties: {
            script: { type: 'string' }
          }
        }
      });
      scriptText = retryResponse.script?.trim() || scriptText;
    }
  } catch (e) {
    console.error('Script generation failed:', e);
    throw new Error(`Script generation failed: ${e.message}`);
  }

  if (!scriptText || scriptText.length < MIN_SCRIPT_LENGTH) {
    throw new Error(`Generated script too short (${scriptText.length} chars, min ${MIN_SCRIPT_LENGTH})`);
  }

  // Create draft
  const wordCount = scriptText.split(/\s+/).length;
  // Resolve source config: use channel defaults if not explicitly set
  const sourceProviderIds = channel.source_provider_ids?.length > 0 
    ? channel.source_provider_ids 
    : ['yahoo_news', 'new_york_times', 'bloomberg']; // System defaults
  
  const draft = await base44.asServiceRole.entities.AiByteDraft.create({
    channel_id: channel.id,
    channel_name: channel.display_name,
    title: `${channel.display_name} - Draft ${draftIndex + 1}`,
    script_generated_text: scriptText,
    script_final_text: scriptText,
    script_text: scriptText,
    prompt_used: prompt,
    sources_used: sources?.map(s => s.url) || [],
    sources_count: sourcesCount,
    generation_mode: generationMode,
    status: channel.auto_approve_drafts ? 'ready' : 'needs_review',
    generation_source: 'auto-schedule',
    scheduled_for: scheduledFor.toISOString(),
    tts_voice_id: channel.tts_voice_id || 'en-US-Chirp3-HD-Achird',
    speaking_rate: channel.default_speaking_rate || 1.0,
    pitch: channel.default_pitch || 0,
    word_count: wordCount,
    estimated_seconds: Math.round(wordCount / 2.5), // ~2.5 words per second
    // Inherit resolved source config
    source_provider_ids: sourceProviderIds,
    max_sources_per_draft: channel.max_sources_per_draft || 5,
    news_recency_hours: channel.news_recency_hours || 24,
  });

  return draft;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    const { channel_id, force_regenerate } = await req.json();

    if (!channel_id) {
      return Response.json({ error: 'channel_id required' }, { status: 400 });
    }

    // Get channel
    const channel = await base44.asServiceRole.entities.AiChannel.get(channel_id);
    if (!channel) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    // Check if already generated today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lastGen = channel.last_schedule_generated_at ? new Date(channel.last_schedule_generated_at) : null;
    lastGen?.setHours(0, 0, 0, 0);

    if (!force_regenerate && lastGen?.getTime() === today.getTime()) {
      return Response.json({ ok: true, count: 0, message: 'Already generated today' });
    }

    // Fetch sources
    let sources = [];
    try {
      const newsResponse = await base44.asServiceRole.functions.invoke('fetchNewsForChannel', {
        channel_id,
      });
      sources = newsResponse.data?.sources || [];
    } catch (e) {
      console.error('Failed to fetch sources, using fallback mode:', e);
    }

    // Get schedule times
    const scheduleTimes = channel.schedule_times || ['08:00', '11:00', '14:00', '17:00', '20:00'];
    const draftCount = Math.min(channel.daily_draft_count || 5, scheduleTimes.length);

    // Generate drafts with scripts
    const drafts = [];
    const failedIndices = [];

    for (let i = 0; i < draftCount; i++) {
      try {
        const [hours, minutes] = scheduleTimes[i]?.split(':') || ['08', '00'];
        const scheduledFor = new Date();
        scheduledFor.setHours(parseInt(hours), parseInt(minutes), 0, 0);

        const draft = await generateScriptForDraft(base44, channel, sources, i, scheduledFor);
        drafts.push(draft);
      } catch (e) {
        console.error(`Failed to generate draft ${i + 1}:`, e);
        failedIndices.push(i);
        // Create failed draft record
        try {
          const [hours, minutes] = scheduleTimes[i]?.split(':') || ['08', '00'];
          const scheduledFor = new Date();
          scheduledFor.setHours(parseInt(hours), parseInt(minutes), 0, 0);

          await base44.asServiceRole.entities.AiByteDraft.create({
            channel_id,
            channel_name: channel.display_name,
            title: `${channel.display_name} - Draft ${i + 1} (Failed)`,
            status: 'failed',
            generation_source: 'auto-schedule',
            scheduled_for: scheduledFor.toISOString(),
            error_step: 'script_generation',
            error_message: e.message,
          });
        } catch (logErr) {
          console.error('Failed to log error draft:', logErr);
        }
      }
    }

    // Update channel metadata
    await base44.asServiceRole.entities.AiChannel.update(channel_id, {
      last_schedule_generated_at: new Date().toISOString(),
      last_generated_at: new Date().toISOString(),
    });

    return Response.json({
      ok: true,
      count: drafts.length,
      failed_count: failedIndices.length,
      drafts: drafts.map(d => ({ id: d.id, title: d.title, scheduled_for: d.scheduled_for })),
      message: failedIndices.length > 0 
        ? `Generated ${drafts.length} drafts, ${failedIndices.length} failed` 
        : `Generated ${drafts.length} drafts with scripts`
    });
  } catch (error) {
    console.error('Error generating drafts:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});