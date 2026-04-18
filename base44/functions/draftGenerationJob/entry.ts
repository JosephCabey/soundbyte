import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Find all queued drafts
    const queuedDrafts = await base44.asServiceRole.entities.Draft.filter({ status: 'queued' });

    if (queuedDrafts.length === 0) {
      return Response.json({ 
        success: true, 
        message: 'No queued drafts found',
        processed: 0 
      });
    }

    const results = [];

    for (const draft of queuedDrafts) {
      try {
        const existingLog = draft.generation_log || [];
        
        // Set status to generating_script
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'generating_script',
          generation_log: [
            ...existingLog,
            { timestamp: new Date().toISOString(), step: 'script', message: 'Starting script generation' }
          ]
        });

        // Get channel information
        const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
        
        if (!channel) {
          throw new Error('Channel not found');
        }

        // Build prompt using channel prompt
        const systemPrompt = channel.prompt || 'You are a content creator. Write an engaging script for audio content.';
        
        // Generate script using LLM
        const response = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `${systemPrompt}\n\nGenerate a script for a short audio byte (60-90 seconds when read aloud). Make it engaging, conversational, and suitable for audio narration.`,
          add_context_from_internet: true,
        });

        const scriptText = typeof response === 'string' ? response : response.content || response.text || '';

        if (!scriptText || scriptText.length < 50) {
          throw new Error('Generated script is too short or empty');
        }

        // Save script and set status to script_ready
        const updatedDraft = await base44.asServiceRole.entities.Draft.get(draft.id);
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          scriptText: scriptText,
          status: 'script_ready',
          generation_log: [
            ...(updatedDraft.generation_log || []),
            { timestamp: new Date().toISOString(), step: 'script', message: `Script generated (${scriptText.length} chars)` }
          ]
        });

        results.push({
          draftId: draft.id,
          status: 'success',
          scriptLength: scriptText.length
        });

      } catch (error) {
        // Set status to failed and save error message
        const updatedDraft = await base44.asServiceRole.entities.Draft.get(draft.id);
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'failed',
          errorMessage: error.message || 'Unknown error during script generation',
          generation_log: [
            ...(updatedDraft.generation_log || []),
            { timestamp: new Date().toISOString(), step: 'script', message: `Error: ${error.message}` }
          ]
        });

        results.push({
          draftId: draft.id,
          status: 'failed',
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      processed: queuedDrafts.length,
      results: results
    });

  } catch (error) {
    console.error('DraftGenerationJob error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});