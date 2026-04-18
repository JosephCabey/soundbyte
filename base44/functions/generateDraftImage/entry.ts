import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();
    
    // Check if this is an entity automation trigger
    if (payload.event && payload.data) {
      const { event, data, old_data } = payload;
      
      // Only proceed if status changed to "audio_ready"
      if (data.status === 'audio_ready' && old_data?.status !== 'audio_ready') {
        const draftId = event.entity_id;
        const draft = data;
        
        return await processImageGeneration(base44, draftId, draft);
      }
      
      return Response.json({ success: true, message: 'No action needed' });
    }
    
    // Support manual invocation with draftId
    const { draftId } = payload;

    if (!draftId) {
      return Response.json({ error: 'draftId is required' }, { status: 400 });
    }

    // Get the draft
    const draft = await base44.asServiceRole.entities.Draft.get(draftId);
    
    if (!draft) {
      return Response.json({ error: 'Draft not found' }, { status: 404 });
    }
    
    return await processImageGeneration(base44, draftId, draft);

  } catch (error) {
    console.error('generateDraftImage error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});

async function processImageGeneration(base44, draftId, draft) {
  if (!draft.title && !draft.scriptText) {
    return Response.json({ error: 'No content to generate image from' }, { status: 400 });
  }

  try {
    const existingLog = draft.generation_log || [];
    
    // Set status to generating_image
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'generating_image',
      generation_log: [
        ...existingLog,
        { timestamp: new Date().toISOString(), step: 'image', message: 'Starting image generation' }
      ]
    });

    // Get channel for image prompt
    const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
    
    // Build image generation prompt
    const title = draft.title || 'Audio content';
    const scriptPreview = draft.scriptText?.substring(0, 200) || '';
    
    const imagePrompt = `Create cover artwork for an audio byte titled "${title}". 
${scriptPreview ? `Content preview: ${scriptPreview}...` : ''}
Style: Modern, eye-catching, suitable for podcast/audio content. High quality, professional.`;

    // Generate image
    const imageResult = await base44.asServiceRole.integrations.Core.GenerateImage({
      prompt: imagePrompt
    });

    const imageUrl = imageResult.url;

    if (!imageUrl) {
      throw new Error('No image URL returned from image generation');
    }

    // Save imageUrl and set status to ready
    const updatedDraft = await base44.asServiceRole.entities.Draft.get(draftId);
    await base44.asServiceRole.entities.Draft.update(draftId, {
      imageUrl: imageUrl,
      status: 'ready',
      generation_log: [
        ...(updatedDraft.generation_log || []),
        { timestamp: new Date().toISOString(), step: 'image', message: 'Image generated successfully' }
      ]
    });

    return Response.json({
      success: true,
      draftId: draftId,
      imageUrl: imageUrl
    });

  } catch (error) {
    // Set status to failed and save error message
    const updatedDraft = await base44.asServiceRole.entities.Draft.get(draftId);
    await base44.asServiceRole.entities.Draft.update(draftId, {
      status: 'failed',
      errorMessage: `Image generation failed: ${error.message}`,
      generation_log: [
        ...(updatedDraft.generation_log || []),
        { timestamp: new Date().toISOString(), step: 'image', message: `Error: ${error.message}` }
      ]
    });

    return Response.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}