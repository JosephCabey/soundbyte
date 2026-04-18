import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { script_text, channel_name, channel_handle, topic_tags, tone } = await req.json();

    if (!script_text || script_text.trim().length === 0) {
      return Response.json({ error: 'Script text is required' }, { status: 400 });
    }

    // Build tone guidance
    const toneGuide = {
      'Default': 'engaging and informative',
      'News': 'authoritative, newsroom-style, objective',
      'Hype': 'exciting, energetic, enthusiastic with emojis',
      'Funny': 'witty, humorous, entertaining with light comedy',
      'Minimal': 'brief, direct, no fluff',
      'Professional': 'polished, formal, business-appropriate'
    }[tone] || 'engaging and informative';

    const topicsContext = topic_tags?.length > 0 ? `Topics: ${topic_tags.join(', ')}` : '';
    
    const prompt = `You are a social media content strategist for "${channel_name}" (@${channel_handle}), an audio podcast channel.

${topicsContext}

Based on this podcast script, generate post metadata with a ${toneGuide} tone:

SCRIPT:
${script_text.substring(0, 1500)}

Generate:
1. Three title options (8-12 words each, catchy and clear)
2. Two caption options (30-60 words each, ${toneGuide})
3. 8-15 relevant hashtags (lowercase, no spaces, single words or compound words)

Guidelines:
- Titles should be attention-grabbing and describe the content
- Captions should engage the audience and provide context
- Hashtags should be discoverable and relevant to the content
- Match the specified tone: ${toneGuide}`;

    const response = await base44.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: {
        type: 'object',
        properties: {
          titles: {
            type: 'array',
            items: { type: 'string' },
            minItems: 3,
            maxItems: 3
          },
          captions: {
            type: 'array',
            items: { type: 'string' },
            minItems: 2,
            maxItems: 2
          },
          hashtags: {
            type: 'array',
            items: { type: 'string' },
            minItems: 8,
            maxItems: 15
          }
        },
        required: ['titles', 'captions', 'hashtags']
      }
    });

    // Normalize hashtags
    const normalizedHashtags = response.hashtags
      .map(tag => tag.toLowerCase().replace(/[^a-z0-9]/g, ''))
      .filter(tag => tag.length > 0)
      .slice(0, 15);

    // Remove duplicates
    const uniqueHashtags = [...new Set(normalizedHashtags)];

    return Response.json({
      ok: true,
      titles: response.titles,
      captions: response.captions,
      hashtags: uniqueHashtags,
    });
  } catch (error) {
    console.error('❌ Error generating post metadata:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});