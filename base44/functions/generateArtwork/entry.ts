import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { byte_id, draft_id, title, topics = [] } = await req.json();
    const id = byte_id || draft_id;

    if (!id) {
      return Response.json({
        ok: false,
        error: 'byte_id or draft_id is required',
      }, { status: 400 });
    }

    console.log('[generateArtwork] Starting for', { id, title });

    // Build prompt for cover art
    const topicsStr = topics.slice(0, 3).join(', ');
    const prompt = `Professional podcast/audio episode cover image for: "${title}"${topicsStr ? ` (Topics: ${topicsStr})` : ''}`;

    // Call unified image generation service
    const response = await base44.functions.invoke('generateImageAsset', {
      prompt: prompt,
      style: 'realistic',
      aspect: '16:9',
      transparent: false,
      purpose: 'cover',
    });

    if (response.status !== 200 || !response.data.imageUrl) {
      throw new Error(response.data.error || 'Image generation failed');
    }

    const imageUrl = response.data.imageUrl;
    console.log('[generateArtwork] Image generated:', { url: imageUrl, requestId: response.data.requestId });

    // Update the byte or draft with the artwork URL
    if (byte_id) {
      await base44.entities.Byte.update(byte_id, {
        cover_image_url: imageUrl,
      });
    } else if (draft_id) {
      await base44.entities.AiByteDraft.update(draft_id, {
        artwork_url: imageUrl,
      });
    }

    return Response.json({
      ok: true,
      id,
      artwork_url: imageUrl,
      debug: {
        requestId: response.data.requestId,
        provider: response.data.provider,
        model: response.data.model,
      }
    });
  } catch (error) {
    console.error('[generateArtwork] Error:', error.message);
    return Response.json({
      ok: false,
      error: error?.message || 'Artwork generation failed',
    }, { status: 500 });
  }
});