import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 403 });
    }

    const { channel_id, training_profile, user_prompt } = await req.json();

    if (!channel_id || !training_profile || !user_prompt) {
      return Response.json({
        ok: false,
        error: 'Missing required fields: channel_id, training_profile, user_prompt',
      }, { status: 400 });
    }

    // Get channel data
    const channels = await base44.entities.AiChannel.filter({ id: channel_id });
    if (channels.length === 0) {
      return Response.json({ ok: false, error: 'Channel not found' }, { status: 404 });
    }
    const channel = channels[0];

    // Build the assembled prompt
    const systemPrompt = `You are an AI content generator for the podcast/news channel "${channel.display_name}". 
Topics: ${(channel.topics || []).join(', ')}.
Category: ${channel.voice_preset || 'news'}.
Target duration: ~${training_profile.style.duration_target_seconds || 45} seconds.`;

    // Source info
    const sourceHint = training_profile.sources.allowed_domains?.length > 0 
      ? `Prioritize these sources: ${training_profile.sources.allowed_domains.join(', ')}.`
      : '';

    // Style rules
    const styleRules = [
      `Tone: ${training_profile.style.tone}`,
      `Reading level: ${training_profile.style.reading_level}`,
      training_profile.style.structure_template ? `Structure: ${training_profile.style.structure_template}` : null,
      training_profile.style.call_to_action ? `Always end with: "${training_profile.style.call_to_action}"` : null,
    ].filter(Boolean).join('. ');

    // Do not say
    const doNotSay = training_profile.style.do_not_say?.length > 0
      ? `IMPORTANT: Do NOT use these phrases: ${training_profile.style.do_not_say.join(', ')}.`
      : '';

    // Exclusions
    const exclusions = [];
    if (training_profile.exclusions.excluded_entities?.length > 0) {
      exclusions.push(`Never mention: ${training_profile.exclusions.excluded_entities.join(', ')}`);
    }
    if (training_profile.exclusions.excluded_keywords?.length > 0) {
      exclusions.push(`Avoid keywords: ${training_profile.exclusions.excluded_keywords.join(', ')}`);
    }
    const exclusionText = exclusions.length > 0 ? exclusions.join('. ') : '';

    // Topic mix guidance
    const topicGuidance = training_profile.topic_mix?.length > 0
      ? `Topic distribution: ${training_profile.topic_mix.map(t => `${t.name} (${t.weight}%)`).join(', ')}.`
      : '';

    // Assemble full prompt
    const assembledPrompt = [
      systemPrompt,
      sourceHint,
      styleRules,
      doNotSay,
      exclusionText,
      topicGuidance,
      `User request: ${user_prompt}`,
      'Generate a script for a short podcast/news update that follows all above rules.',
    ].filter(Boolean).join('\n\n');

    // Call LLM to generate
    const llmResponse = await base44.integrations.Core.InvokeLLM({
      prompt: assembledPrompt,
    });

    // Parse for entities (simple approach - just extract capitalized phrases)
    const detectedEntities = [];
    const entityRegex = /[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g;
    const matches = (llmResponse || '').match(entityRegex) || [];
    matches.slice(0, 5).forEach(entity => {
      if (entity.length > 3 && !detectedEntities.includes(entity)) {
        detectedEntities.push(entity);
      }
    });

    // Check for exclusions in output
    const appliedRules = [];
    const warnings = [];

    if (training_profile.style.do_not_say?.length > 0) {
      const found = training_profile.style.do_not_say.filter(phrase =>
        llmResponse.toLowerCase().includes(phrase.toLowerCase())
      );
      if (found.length > 0) {
        warnings.push(`Generated text contains excluded phrases: ${found.join(', ')}`);
      } else {
        appliedRules.push(`Excluded phrases avoided: ${training_profile.style.do_not_say.join(', ')}`);
      }
    }

    if (training_profile.exclusions.excluded_entities?.length > 0) {
      const found = training_profile.exclusions.excluded_entities.filter(entity =>
        llmResponse.toLowerCase().includes(entity.toLowerCase())
      );
      if (found.length > 0) {
        warnings.push(`Excluded entities mentioned: ${found.join(', ')}`);
      } else {
        appliedRules.push(`Excluded entities avoided: ${training_profile.exclusions.excluded_entities.join(', ')}`);
      }
    }

    if (training_profile.style.tone) {
      appliedRules.push(`Applied tone: ${training_profile.style.tone}`);
    }

    if (training_profile.style.reading_level) {
      appliedRules.push(`Applied reading level: ${training_profile.style.reading_level}`);
    }

    return Response.json({
      ok: true,
      result: {
        script: llmResponse,
        assembled_prompt: assembledPrompt,
        detected_entities: detectedEntities,
        applied_rules: appliedRules,
        warnings: warnings,
      },
    });
  } catch (error) {
    console.error('Error:', error);
    return Response.json({
      ok: false,
      error: error.message,
    }, { status: 500 });
  }
});