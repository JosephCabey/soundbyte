import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { draftId } = await req.json();

    if (!draftId) {
      return Response.json({ error: 'draftId is required' }, { status: 400 });
    }

    // Load draft
    const drafts = await base44.asServiceRole.entities.AiByteDraft.filter({ id: draftId });
    if (drafts.length === 0) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }

    let draft = drafts[0];
    const nowISO = new Date().toISOString();

    // Update heartbeat
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      last_heartbeat_at: nowISO,
    });

    // If already done, return early
    if (draft.current_step === 'done' || draft.generation_status === 'ready') {
      return Response.json({ ok: true, step: 'done', message: 'Pipeline already complete' });
    }

    // If failed, don't continue (requires manual retry)
    if (draft.generation_status === 'failed') {
      return Response.json({ ok: false, step: draft.current_step, message: 'Pipeline failed, manual retry required' });
    }

    const currentStep = draft.current_step;

    try {
      // Execute current step
      switch (currentStep) {
        case 'sources':
          await executeSourcesStep(base44, draft, draftId);
          break;
        case 'script':
          await executeScriptStep(base44, draft, draftId);
          break;
        case 'title':
          await executeTitleStep(base44, draft, draftId);
          break;
        case 'audio':
          await executeAudioStep(base44, draft, draftId);
          break;
        case 'image':
          await executeImageStep(base44, draft, draftId);
          break;
        default:
          throw new Error(`Unknown step: ${currentStep}`);
      }

      // Reload draft after step execution
      draft = (await base44.asServiceRole.entities.AiByteDraft.filter({ id: draftId }))[0];

      // Check if all steps are complete
      const allComplete = 
        draft.sources_status === 'complete' &&
        draft.script_status === 'complete' &&
        draft.title_status === 'complete' &&
        draft.audio_status === 'complete' &&
        draft.image_status === 'complete';

      if (allComplete) {
        // Finalize pipeline
        await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
          current_step: 'done',
          generation_status: 'ready',
          status: 'review',
        });

        return Response.json({ ok: true, step: 'done', message: 'Pipeline complete' });
      }

      // Determine next step
      const nextStep = getNextStep(draft);
      await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
        current_step: nextStep,
      });

      return Response.json({ ok: true, step: currentStep, next: nextStep, message: `Step ${currentStep} complete` });

    } catch (error) {
      console.error(`Step ${currentStep} failed:`, error);

      // Mark step as failed
      const statusField = `${currentStep}_status`;
      await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
        [statusField]: 'failed',
        generation_status: 'failed',
        error_step: currentStep,
        error_code: error.code || 'STEP_FAILED',
        error_message: error.message || 'Unknown error',
        error_detail: error.stack || JSON.stringify(error),
        last_error_at: nowISO,
        retry_count: (draft.retry_count || 0) + 1,
      });

      return Response.json({ 
        ok: false, 
        step: currentStep, 
        error: error.message 
      }, { status: 500 });
    }

  } catch (error) {
    console.error('continueDraftPipeline error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});

// Step execution functions

async function executeSourcesStep(base44, draft, draftId) {
  // Safety: If sources already exist, mark complete
  if (draft.sources && draft.sources.length > 0) {
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      sources_status: 'complete',
    });
    return;
  }

  // Set status to generating
  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    sources_status: 'generating',
  });

  // Fetch channel
  const channel = (await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channel_id }))[0];
  if (!channel) throw new Error('Channel not found');

  // Placeholder: Generate sources using LLM with web search
  const response = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: `Find 3 recent news articles about: ${channel.display_name}. Return a JSON array of {title, url, publisher} objects.`,
    add_context_from_internet: true,
    response_json_schema: {
      type: 'object',
      properties: {
        sources: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              url: { type: 'string' },
              publisher: { type: 'string' }
            }
          }
        }
      }
    }
  });

  const sources = response.sources || [];
  const sourcesWithTimestamp = sources.map(s => ({ ...s, usedAt: new Date().toISOString() }));

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    sources: sourcesWithTimestamp,
    sources_status: 'complete',
  });
}

async function executeScriptStep(base44, draft, draftId) {
  // Safety: If script already exists, mark complete
  if (draft.script_text && draft.script_text.trim().length > 0) {
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      script_status: 'complete',
    });
    return;
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    script_status: 'generating',
  });

  // Fetch channel
  const channel = (await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channel_id }))[0];
  if (!channel) throw new Error('Channel not found');

  // Generate script using sources
  const sourcesText = draft.sources?.map(s => `- ${s.title} (${s.publisher})`).join('\n') || 'No sources';
  
  const response = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: `Write a 30-second audio script about ${channel.display_name} based on these sources:\n${sourcesText}\n\nWrite in a conversational news style. Return only the script text.`,
    add_context_from_internet: false,
  });

  const scriptText = typeof response === 'string' ? response : response.script || '';

  if (!scriptText || scriptText.trim().length < 50) {
    throw new Error('Generated script too short');
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    script_text: scriptText.trim(),
    script_status: 'complete',
  });
}

async function executeTitleStep(base44, draft, draftId) {
  // Safety: If title already exists, mark complete
  if (draft.title && draft.title.trim().length > 0) {
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      title_status: 'complete',
    });
    return;
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    title_status: 'generating',
  });

  // Generate title from script
  const response = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt: `Create a short, catchy title (max 60 chars) for this audio script:\n\n${draft.script_text}\n\nReturn only the title.`,
    add_context_from_internet: false,
  });

  const title = typeof response === 'string' ? response.trim() : response.title || 'Untitled';

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    title: title.substring(0, 100),
    title_status: 'complete',
  });
}

async function executeAudioStep(base44, draft, draftId) {
  // Safety: If audio already exists, mark complete
  if (draft.audio_url && draft.audio_url.trim().length > 0) {
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      audio_status: 'complete',
    });
    return;
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    audio_status: 'generating',
  });

  // Placeholder: In real implementation, call TTS API
  // For now, just mark as complete with a placeholder URL
  const placeholderAudioUrl = `https://placeholder.audio/${draftId}.mp3`;

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    audio_url: placeholderAudioUrl,
    audio_status: 'complete',
  });
}

async function executeImageStep(base44, draft, draftId) {
  // Safety: If image already exists, mark complete
  if (draft.image_url && draft.image_url.trim().length > 0) {
    await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
      image_status: 'complete',
    });
    return;
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    image_status: 'generating',
  });

  // Generate image using AI
  const channel = (await base44.asServiceRole.entities.AiChannel.filter({ id: draft.channel_id }))[0];
  const imagePrompt = `Create cover artwork for: ${draft.title}. Style: modern, clean, news-worthy`;

  const response = await base44.asServiceRole.integrations.Core.GenerateImage({
    prompt: imagePrompt,
  });

  const imageUrl = response.url;

  if (!imageUrl) {
    throw new Error('Failed to generate image');
  }

  await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
    image_url: imageUrl,
    image_status: 'complete',
  });
}

function getNextStep(draft) {
  const steps = ['sources', 'script', 'title', 'audio', 'image', 'done'];
  const currentIndex = steps.indexOf(draft.current_step);
  
  // Find the next incomplete step
  if (draft.sources_status !== 'complete') return 'sources';
  if (draft.script_status !== 'complete') return 'script';
  if (draft.title_status !== 'complete') return 'title';
  if (draft.audio_status !== 'complete') return 'audio';
  if (draft.image_status !== 'complete') return 'image';
  
  return 'done';
}