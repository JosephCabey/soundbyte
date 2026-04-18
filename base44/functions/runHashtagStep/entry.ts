import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { byteId } = await req.json();

    if (!byteId) {
      return Response.json({ 
        success: false, 
        error: 'BYTE_ID_REQUIRED' 
      }, { status: 400 });
    }

    console.log(`🏷️ Running hashtag step for byte: ${byteId}`);

    // Fetch the byte
    const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
    if (!bytes || bytes.length === 0) {
      return Response.json({ 
        success: false, 
        error: 'BYTE_NOT_FOUND' 
      }, { status: 404 });
    }

    const byte = bytes[0];

    // Check if hashtags are already ready (idempotent)
    if (byte.hashtag_status === 'ready') {
      console.log('✅ Hashtags already generated');
      return Response.json({ 
        success: true, 
        message: 'Hashtags already generated',
        hashtags: byte.hashtags || []
      });
    }

    // Require script to be ready
    if (byte.audio_status !== 'ready' && !byte.script_text) {
      console.log('⏸️ Script not ready yet');
      return Response.json({ 
        success: false, 
        error: 'SCRIPT_NOT_READY',
        message: 'Script must be generated before hashtags'
      }, { status: 400 });
    }

    // Mark as generating
    await base44.asServiceRole.entities.Byte.update(byteId, {
      hashtag_status: 'generating',
      hashtag_last_attempt_at: new Date().toISOString(),
    });

    // Get channel info if available
    let channelInfo = '';
    if (byte.channel_id) {
      const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: byte.channel_id });
      if (channels && channels.length > 0) {
        const channel = channels[0];
        channelInfo = `Channel: ${channel.display_name} (@${channel.handle})`;
      }
    }

    // Prepare content for AI
    const scriptPreview = byte.script_text?.substring(0, 800) || '';
    const title = byte.title || 'Untitled';

    const prompt = `Generate 3-6 relevant hashtags for this audio content.

${channelInfo ? channelInfo + '\n' : ''}Title: ${title}

Script preview:
${scriptPreview}

Requirements:
- Generate 3-6 hashtags
- Make them specific and relevant to the content
- Use title case (e.g., #News, #Sports, #Technology)
- Include both broad and specific tags
- Return ONLY the hashtags separated by commas, nothing else

Example format: #News, #BreakingNews, #Politics, #USNews`;

    // Generate hashtags using AI
    let generatedTags = [];
    try {
      const aiResponse = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: prompt,
      });

      const rawResponse = aiResponse.trim();
      console.log('📝 AI response:', rawResponse);

      // Parse hashtags from response
      generatedTags = rawResponse
        .split(/[,\n]/)
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0)
        .map(tag => {
          // Ensure tag starts with #
          if (!tag.startsWith('#')) {
            tag = '#' + tag;
          }
          // Remove invalid characters (keep only letters, numbers, #)
          tag = tag.replace(/[^#a-zA-Z0-9]/g, '');
          return tag;
        })
        .filter(tag => tag.length > 1 && tag !== '#')
        .slice(0, 6); // Max 6 tags

    } catch (aiError) {
      console.error('❌ AI generation failed:', aiError);
      
      // Fallback: use channel default tags if available
      if (byte.channel_id) {
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: byte.channel_id });
        if (channels && channels.length > 0 && channels[0].default_hashtags) {
          generatedTags = channels[0].default_hashtags;
          console.log('⚠️ Using channel default tags as fallback');
        }
      }
      
      if (generatedTags.length === 0) {
        // Final fallback: generic tags based on channel name
        const channelHandle = byte.channel_handle || 'byte';
        generatedTags = [`#${channelHandle.replace(/[^a-zA-Z0-9]/g, '')}`, '#Audio', '#Content'];
        console.log('⚠️ Using generic fallback tags');
      }
    }

    // Remove duplicates (case-insensitive)
    const uniqueTags = [];
    const seenLower = new Set();
    for (const tag of generatedTags) {
      const lower = tag.toLowerCase();
      if (!seenLower.has(lower)) {
        uniqueTags.push(tag);
        seenLower.add(lower);
      }
    }
    generatedTags = uniqueTags;

    // Create normalized versions (lowercase without #)
    const normalizedTags = generatedTags.map(tag => tag.toLowerCase().replace('#', ''));

    // Primary hashtag is the first one
    const primaryHashtag = generatedTags[0] || null;

    console.log(`✅ Generated ${generatedTags.length} hashtags:`, generatedTags);

    // Update byte with hashtags
    await base44.asServiceRole.entities.Byte.update(byteId, {
      hashtags: generatedTags,
      hashtags_norm: normalizedTags,
      primary_hashtag: primaryHashtag,
      hashtag_status: 'ready',
      hashtag_error: null,
    });

    // Upsert Hashtag entities and create ByteHashtag joins
    for (const tag of generatedTags) {
      const tagNorm = tag.toLowerCase().replace('#', '');
      
      // Check if hashtag exists
      const existingTags = await base44.asServiceRole.entities.Hashtag.filter({ tag_norm: tagNorm });
      
      let hashtagId;
      if (existingTags && existingTags.length > 0) {
        // Update existing
        const existingTag = existingTags[0];
        hashtagId = existingTag.id;
        await base44.asServiceRole.entities.Hashtag.update(hashtagId, {
          last_used_at: new Date().toISOString(),
          byte_count_all: (existingTag.byte_count_all || 0) + 1,
        });
      } else {
        // Create new
        const newTag = await base44.asServiceRole.entities.Hashtag.create({
          tag: tag,
          tag_norm: tagNorm,
          last_used_at: new Date().toISOString(),
          byte_count_all: 1,
        });
        hashtagId = newTag.id;
      }

      // Create ByteHashtag join (check if exists first)
      const existingJoins = await base44.asServiceRole.entities.ByteHashtag.filter({
        byte_id: byteId,
        hashtag_id: hashtagId,
      });

      if (!existingJoins || existingJoins.length === 0) {
        await base44.asServiceRole.entities.ByteHashtag.create({
          byte_id: byteId,
          hashtag_id: hashtagId,
        });
      }
    }

    console.log('✅ Hashtag step completed');

    return Response.json({
      success: true,
      message: 'Hashtags generated successfully',
      hashtags: generatedTags,
      hashtags_norm: normalizedTags,
      primary_hashtag: primaryHashtag,
    });

  } catch (error) {
    console.error('❌ runHashtagStep error:', error);

    // Try to mark as failed if we have byteId
    try {
      const { byteId } = await req.json();
      if (byteId) {
        const base44 = createClientFromRequest(req);
        await base44.asServiceRole.entities.Byte.update(byteId, {
          hashtag_status: 'failed',
          hashtag_error: error.message,
          hashtag_last_attempt_at: new Date().toISOString(),
        });
      }
    } catch (updateError) {
      console.error('Failed to update byte status:', updateError);
    }

    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});