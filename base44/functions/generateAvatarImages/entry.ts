import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const requestId = `img_${Date.now()}`;
  console.log(`[${requestId}] 🎨 Image generation request started`);

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      console.error(`[${requestId}] ❌ Unauthorized`);
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    console.log(`[${requestId}] 📦 Request body:`, JSON.stringify(body, null, 2));

    const { ownerType, ownerId, promptText, stylePreset, backgroundMode } = body;

    if (!ownerType || !ownerId) {
      console.error(`[${requestId}] ❌ Missing required fields`);
      return Response.json({ error: 'Missing ownerType or ownerId' }, { status: 400 });
    }

    // Build base prompt
    let basePrompt = promptText?.trim() || '';

    if (!basePrompt) {
      console.log(`[${requestId}] 📝 Building default prompt for ${ownerType}`);
      if (ownerType === 'channel') {
        const channels = await base44.entities.AiChannel.filter({ id: ownerId });
        if (channels.length > 0) {
          const channel = channels[0];
          const topics = channel.topics?.join(', ') || 'general';
          basePrompt = `${channel.display_name} — ${topics} channel avatar`;
        } else {
          basePrompt = 'clean modern channel avatar';
        }
      } else {
        const profiles = await base44.entities.UserProfile.filter({ user_email: ownerId });
        if (profiles.length > 0) {
          const profile = profiles[0];
          basePrompt = `${profile.display_name || profile.username} — profile avatar`;
        } else {
          basePrompt = 'clean modern profile avatar';
        }
      }
    }

    console.log(`[${requestId}] 📝 Base prompt: "${basePrompt}"`);

    // Style modifiers
    const styleModifiers = {
      'minimal clean simple': 'minimal, clean, simple shapes, strong negative space',
      'glass morphism translucent': 'glassmorphism, soft glow, translucent layers',
      'cartoon playful illustrated': 'bold outlines, playful, flat shading',
      'realistic photographic detailed': 'high detail, realistic lighting, photorealistic',
      'futuristic sci-fi neon': 'neon accents, sleek, sci-fi materials',
      'sports athletic dynamic': 'dynamic, energetic, bold colors, athletic',
      'professional news broadcast': 'clean, professional, modern, broadcast quality',
      'music artistic vibrant': 'vibrant, artistic, creative, musical',
    };

    const styleText = styleModifiers[stylePreset] || 'clean and modern';
    const bgText = backgroundMode === 'transparent' 
      ? 'transparent background' 
      : backgroundMode === 'gradient'
      ? 'smooth gradient background'
      : 'solid background';

    const finalPrompt = `${basePrompt}. Style: ${styleText}. Theme: professional, media brand. Use abstract or logo-style visuals. No faces unless requested. High contrast, app-friendly, 1:1 square. ${bgText}. No text, no watermarks.`;

    console.log(`[${requestId}] 🎯 Final prompt: "${finalPrompt}"`);
    
    const startTime = Date.now();
    const imageUrls = [];
    const errors = [];

    // Generate 4 variations
    console.log(`[${requestId}] 🔄 Starting generation of 4 variations...`);
    
    for (let i = 0; i < 4; i++) {
      try {
        console.log(`[${requestId}] 🎨 Generating variation ${i + 1}/4...`);
        
        const variationPrompt = `${finalPrompt} (version ${i + 1})`;
        console.log(`[${requestId}] 📝 Variation ${i + 1} prompt: "${variationPrompt}"`);
        
        const result = await base44.integrations.Core.GenerateImage({ 
          prompt: variationPrompt
        });

        console.log(`[${requestId}] 📊 Variation ${i + 1} result:`, JSON.stringify(result, null, 2));

        if (result && result.url) {
          imageUrls.push(result.url);
          console.log(`[${requestId}] ✅ Variation ${i + 1} SUCCESS: ${result.url}`);
        } else {
          const errorMsg = `No URL in result: ${JSON.stringify(result)}`;
          console.warn(`[${requestId}] ⚠️ Variation ${i + 1} FAILED: ${errorMsg}`);
          errors.push({ variation: i + 1, error: errorMsg });
        }
      } catch (error) {
        const errorMsg = error.message || String(error);
        console.error(`[${requestId}] ❌ Variation ${i + 1} ERROR:`, errorMsg);
        console.error(`[${requestId}] ❌ Full error:`, error);
        errors.push({ variation: i + 1, error: errorMsg });
      }
    }

    const durationMs = Date.now() - startTime;
    console.log(`[${requestId}] ⏱️ Total generation time: ${durationMs}ms`);
    console.log(`[${requestId}] 📊 Results: ${imageUrls.length} successful, ${errors.length} failed`);

    if (imageUrls.length === 0) {
      console.error(`[${requestId}] ❌ ALL GENERATIONS FAILED`);
      console.error(`[${requestId}] ❌ Errors:`, JSON.stringify(errors, null, 2));
      return Response.json({ 
        error: 'Failed to generate any images. Please try again.',
        code: 'ALL_GENERATIONS_FAILED',
        durationMs,
        errors,
        debug: {
          requestId,
          finalPrompt,
          stylePreset,
          backgroundMode,
        }
      }, { status: 500 });
    }

    // Create AvatarAsset records
    try {
      console.log(`[${requestId}] 💾 Creating ${imageUrls.length} AvatarAsset records...`);
      await Promise.all(imageUrls.map((url, idx) => 
        base44.asServiceRole.entities.AvatarAsset.create({
          owner_type: ownerType,
          owner_id: ownerId,
          source_type: 'ai',
          original_image_url: url,
          edited_image_url: url,
          thumb_url: url,
          prompt_text: finalPrompt,
          prompt_style: stylePreset || '',
          background_mode: backgroundMode || '',
          is_active: false,
        })
      ));
      console.log(`[${requestId}] ✅ Created ${imageUrls.length} AvatarAsset records`);
    } catch (error) {
      console.warn(`[${requestId}] ⚠️ AvatarAsset creation failed:`, error.message);
    }

    console.log(`[${requestId}] ✅ SUCCESS - Returning ${imageUrls.length} images`);

    return Response.json({ 
      images: imageUrls,
      prompt_used: finalPrompt,
      count: imageUrls.length,
      debug: {
        requestId,
        provider: 'core',
        durationMs,
        backgroundMode,
        successCount: imageUrls.length,
        failureCount: errors.length,
        errors: errors.length > 0 ? errors : undefined,
      }
    });

  } catch (error) {
    console.error(`[${requestId}] ❌ FATAL ERROR:`, error.message);
    console.error(`[${requestId}] ❌ Stack:`, error.stack);
    return Response.json({ 
      error: error.message || 'Internal server error',
      code: 'INTERNAL_ERROR',
      debug: {
        requestId,
      }
    }, { status: 500 });
  }
});