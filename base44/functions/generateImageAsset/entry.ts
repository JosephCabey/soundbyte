import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Unified Image Generation Service
 * Used by both Avatar Studio and Byte Cover Art
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { 
      prompt, 
      style, 
      aspect = '1:1', 
      transparent = false, 
      purpose = 'avatar', 
      seed 
    } = await req.json();

    if (!prompt) {
      return Response.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const requestId = crypto.randomUUID();
    const startTime = Date.now();

    console.log('🎨 Image generation request:', {
      requestId,
      purpose,
      prompt: prompt.substring(0, 100),
      style,
      aspect,
      transparent,
      userId: user.email,
    });

    // Build style modifiers
    const styleModifiers = {
      minimal: 'minimal vector feel, simple shapes, strong negative space',
      glass: 'glassmorphism, soft glow, translucent layers',
      cartoon: 'bold outlines, playful, flat shading',
      realistic: 'high detail, realistic lighting, photorealistic',
      futuristic: 'neon accents, sleek, sci-fi materials',
      sports: 'dynamic, energetic, bold colors',
      news: 'clean, professional, modern',
      music: 'vibrant, artistic, creative'
    };

    // Build constraints based on purpose
    const constraints = purpose === 'avatar' 
      ? 'square icon, centered subject, clean edges, minimal clutter, no text, no watermark, high contrast, app icon style'
      : 'cover art style, dynamic composition, high quality';

    // Build final prompt
    let finalPrompt = prompt.trim();
    
    if (style && styleModifiers[style.toLowerCase()]) {
      finalPrompt += `, ${styleModifiers[style.toLowerCase()]}`;
    }
    
    finalPrompt += `, ${constraints}`;

    if (transparent) {
      finalPrompt += ', transparent background, PNG with alpha channel';
    }

    console.log('📝 Final prompt:', finalPrompt);

    // Generate image using Core integration
    let result;
    let retryCount = 0;
    const maxRetries = 1;

    while (retryCount <= maxRetries) {
      try {
        const generationPrompt = retryCount === 0 
          ? finalPrompt 
          : `${prompt.trim()}, ${constraints}`; // Simplified retry

        console.log(`🔄 Generation attempt ${retryCount + 1}/${maxRetries + 1}`);
        
        result = await base44.integrations.Core.GenerateImage({ 
          prompt: generationPrompt
        });

        if (result?.url) {
          console.log('✅ Image generated:', result.url);
          break;
        } else {
          throw new Error('No URL in generation result');
        }
      } catch (error) {
        console.error(`❌ Attempt ${retryCount + 1} failed:`, error.message);
        
        if (retryCount === maxRetries) {
          const durationMs = Date.now() - startTime;
          
          return Response.json({
            error: 'Image generation failed after retries',
            code: 'GENERATION_FAILED',
            message: error.message || 'Provider returned no valid image',
            providerError: error.toString(),
            requestId,
            durationMs,
            debug: {
              prompt: finalPrompt,
              retries: retryCount + 1,
              purpose,
              style,
              transparent,
            }
          }, { status: 500 });
        }
        
        retryCount++;
      }
    }

    const durationMs = Date.now() - startTime;

    console.log(`✅ Generation complete in ${durationMs}ms`);

    return Response.json({
      imageUrl: result.url,
      requestId,
      provider: 'core',
      model: 'default',
      promptUsed: finalPrompt,
      durationMs,
      metadata: {
        purpose,
        style,
        aspect,
        transparent,
        retries: retryCount,
      }
    });

  } catch (error) {
    console.error('❌ Image generation error:', error);
    return Response.json({
      error: 'Image generation failed',
      code: 'INTERNAL_ERROR',
      message: error.message || 'Unknown error',
      providerError: error.toString(),
    }, { status: 500 });
  }
});