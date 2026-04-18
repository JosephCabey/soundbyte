import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const DURATION_WORD_LIMITS = { '15s': 40, '30s': 85, '60s': 170 };


Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const body = await req.json();
  const { jobId } = body;

  if (!jobId) {
    return Response.json({ ok: false, error: 'jobId required' }, { status: 400 });
  }

  // Load job
  const job = await base44.asServiceRole.entities.TopicByteJob.get(jobId);
  if (!job) {
    return Response.json({ ok: false, error: 'Job not found' }, { status: 404 });
  }

  // Load selected sources
  const allSources = await base44.asServiceRole.entities.TopicSource.filter({ job_id: jobId });
  const selected = allSources.filter(s => s.is_selected !== false);

  if (selected.length === 0) {
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'failed',
      error_message: 'No sources selected',
    });
    return Response.json({ ok: false, error: 'No sources selected' }, { status: 400 });
  }

  // Mark generating
  await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
    status: 'generating_script',
    error_message: null,
  });

  try {
    const topic = job.topic;
    const duration = job.selected_duration || '30s';
    const wordLimit = job.word_limit || DURATION_WORD_LIMITS[duration] || 85;
    const includeCitations = job.include_citations !== false;

    // Build source pack
    const sourcePack = selected.map((s, i) => {
      const date = s.published_at ? new Date(s.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
      return `[${i + 1}] "${s.title}" — ${s.publisher}${date ? ` (${date})` : ''}${s.snippet ? `\n    Summary: ${s.snippet}` : ''}`;
    }).join('\n\n');

    // Script generation prompt
    const scriptPrompt = `You are writing a short audio script for a podcast-style "byte" (a brief news segment).

Topic: "${topic}"
Target length: ${wordLimit} words (strict limit — do NOT exceed)
Duration: ${duration}

Sources:
${sourcePack}

Script requirements:
- HARD LIMIT: ${wordLimit} words maximum. Count carefully. DO NOT exceed ${wordLimit} words under any circumstances.
- Write ONLY the spoken words. No stage directions, no headers, no labels.
- Short, punchy sentences. Optimized for text-to-speech.
- Start with a strong hook (first sentence grabs attention).
- Conversational but authoritative tone.
- End with a clear conclusion or call-to-action.
- Do NOT include URLs or source attributions in the spoken text.${includeCitations ? `\n- After the final sentence, on a new line, add exactly: "Sources: [comma-separated publisher names]" (this line is for captions only, keep it brief, does NOT count toward word limit).` : ''}

Return ONLY the script text. Nothing else.`;

    const scriptResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: scriptPrompt,
      add_context_from_internet: false,
      response_json_schema: {
        type: 'object',
        properties: {
          script: { type: 'string' },
        },
        required: ['script'],
      },
    });

    const rawScript = (scriptResult?.script || scriptResult || '').trim();

    // Split spoken text from citations line
    let spokenScript = rawScript;
    let citationsLine = null;
    if (includeCitations) {
      const citMatch = rawScript.match(/\n(Sources:[^\n]*)$/i);
      if (citMatch) {
        spokenScript = rawScript.slice(0, citMatch.index).trim();
        citationsLine = citMatch[1].trim();
      }
    }

    // Build structured citations
    const citations = selected.map(s => ({
      title: s.title,
      url: s.url,
      publisher: s.publisher,
    }));

    // Generate tags
    const tagsResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `Given this audio byte topic and script, generate 5-8 relevant hashtags (without the # symbol).
Topic: "${topic}"
Script excerpt: "${spokenScript.slice(0, 300)}"

Return JSON: { "tags": ["tag1", "tag2", ...] }`,
      add_context_from_internet: false,
      response_json_schema: {
        type: 'object',
        properties: {
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['tags'],
      },
    });

    const generatedTags = (tagsResult?.tags || []).map(t => t.toLowerCase().replace(/\s+/g, '').replace(/^#/, ''));

    // Save outputs to job (including debug fields)
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'script_ready',
      generated_script: spokenScript,
      script_citations: JSON.stringify(citations),
      citations_line: citationsLine || null,
      generated_tags: generatedTags,
      debug_script_prompt: scriptPrompt,
      debug_source_pack: sourcePack,
    });

    return Response.json({
      ok: true,
      script: spokenScript,
      citations,
      citations_line: citationsLine,
      tags: generatedTags,
    });
  } catch (error) {
    console.error('generateByteFromTopic error:', error);
    await base44.asServiceRole.entities.TopicByteJob.update(jobId, {
      status: 'failed',
      error_message: error.message,
    });
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});