import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { channel_id } = await req.json();

    // Get channel
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: channel_id });
    if (!channels || channels.length === 0) {
      throw new Error('Channel not found');
    }
    const channel = channels[0];

    if (!channel.is_enabled) {
      throw new Error('Channel is disabled. Enable it first.');
    }

    // Generate complete byte draft with AI
    const topicsText = channel.topics.join(', ');
    const prompt = `You are an AI content creator for "${channel.display_name}", a ${topicsText} audio news channel.

Generate a short, engaging audio byte following this style:

CHANNEL STYLE: ${channel.style_guide || 'Informative, engaging, and concise'}

TOPICS: ${topicsText}

Your task:
1. Create a catchy title (3-10 words)
2. Write a complete TTS script (1-3 sentences for comedy, 2-4 for news)
3. Make it conversational and natural for listening
4. No emojis, no stage directions like [pause]
5. Focus on being engaging and entertaining

Return ONLY a JSON object with this structure:
{
  "title": "Your catchy title here",
  "script": "Your complete TTS script here"
}`;

    const aiResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: prompt,
      add_context_from_internet: true,
      response_json_schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          script: { type: "string" }
        },
        required: ["title", "script"]
      }
    });

    if (!aiResponse || !aiResponse.title || !aiResponse.script) {
      throw new Error('AI generation failed - invalid response');
    }

    // Calculate metadata
    const wordCount = aiResponse.script.split(/\s+/).length;
    const estimatedSeconds = Math.round(wordCount / 2.5); // ~150 words per minute

    // Create draft
    const draft = await base44.asServiceRole.entities.AiByteDraft.create({
      channel_id: channel_id,
      title: aiResponse.title,
      script_text: aiResponse.script,
      word_count: wordCount,
      estimated_seconds: estimatedSeconds,
      target_seconds: channel.default_target_seconds || 45,
      voice_id: channel.default_voice_id || 'neutral_newsroom',
      speaking_rate: channel.default_speaking_rate || 1.0,
      pitch: channel.default_pitch || 0.0,
      status: 'needs_review',
      topics: channel.topics,
      sources: [],
    });

    // Create prompt snapshot for auditing
    await base44.asServiceRole.entities.AiPromptSnapshot.create({
      byte_id: draft.id,
      system_prompt_text: 'AI byte generation for channel',
      channel_prompt_text: `Channel: ${channel.display_name}`,
      byte_prompt_text: prompt,
      full_compiled_prompt: prompt,
      prompt_version: 1,
    });

    return Response.json({ 
      success: true,
      draft_id: draft.id,
      title: aiResponse.title,
      script: aiResponse.script,
      word_count: wordCount,
      estimated_seconds: estimatedSeconds,
    });

  } catch (error) {
    return Response.json({ 
      success: false, 
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
});