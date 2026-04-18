import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

// Reset daily counters at midnight
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Reset counters for all channels
    const channels = await base44.asServiceRole.entities.AiChannel.list();

    for (const channel of channels) {
      await base44.asServiceRole.entities.AiChannel.update(channel.id, {
        daily_success_count: 0,
        daily_failure_count: 0
      });
    }

    // Clean up old scheduled posts (older than 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const oldPosts = await base44.asServiceRole.entities.ScheduledPost.filter({
      status: 'published'
    });

    const postsToDelete = oldPosts.filter(p => new Date(p.published_at) < sevenDaysAgo);

    for (const post of postsToDelete) {
      await base44.asServiceRole.entities.ScheduledPost.delete(post.id);
    }

    return Response.json({
      success: true,
      channels_reset: channels.length,
      old_posts_cleaned: postsToDelete.length
    });

  } catch (error) {
    console.error('resetDailyCounters error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});