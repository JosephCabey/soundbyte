import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const now = new Date();
    console.log(`[Scheduler] Running at ${now.toISOString()}`);

    // Fetch app settings once
    const settingsList = await base44.asServiceRole.entities.AppSettings.list();
    const appSettings = settingsList?.[0] || {};

    // ===== DAILY GUARANTEE: Ensure Every Active Channel Gets 5 Posts =====
    const allActiveChannels = await base44.asServiceRole.entities.AiChannel.filter({ active: true });
    const guaranteeResults = [];

    for (const channel of allActiveChannels) {
      try {
        const targetPosts = channel.daily_draft_count || 5;
        const channelTimezone = channel.timezone || 'America/Chicago';

        // Get today's date key in channel timezone (simple approach using UTC offset)
        const today = new Date(now.toLocaleString('en-US', { timeZone: channelTimezone }));
        const dateKey = today.toISOString().split('T')[0];

        console.log(`[Guarantee] ${channel.handle}: Processing for ${dateKey} (target: ${targetPosts})`);

        // 1. Count posts published today for this channel
        const publishedToday = await base44.asServiceRole.entities.Byte.filter({
          channel_id: channel.id,
          status: 'published',
          publishedAt: {
            $gte: new Date(`${dateKey}T00:00:00Z`).toISOString(),
            $lte: new Date(`${dateKey}T23:59:59Z`).toISOString()
          }
        });

        const publishedCount = publishedToday.length;
        const missing = Math.max(0, targetPosts - publishedCount);

        console.log(`[Guarantee] ${channel.handle}: Published ${publishedCount}/${targetPosts}, Missing: ${missing}`);

        // 2. Create or update daily plan if it doesn't exist
        const existingPlans = await base44.asServiceRole.entities.ChannelDailyPlan.filter({
          channel_id: channel.id,
          date_key: dateKey
        });

        if (existingPlans.length === 0) {
          console.log(`[Guarantee] ${channel.handle}: Creating daily plan for ${dateKey}`);
          await base44.asServiceRole.functions.invoke('createDailyPlan', {
            channel_id: channel.id,
            date_key: dateKey
          });
        }

        // 3. If missing > 0, ensure drafts are in pipeline
        if (missing > 0 && channel.source_provider_ids?.length > 0) {
          console.log(`[Guarantee] ${channel.handle}: Need to fill ${missing} slots, generating drafts...`);
          
          try {
            await base44.asServiceRole.functions.invoke('generateTodaysDrafts', {
              channel_id: channel.id
            });
          } catch (err) {
            console.warn(`[Guarantee] ${channel.handle}: Draft generation error (may already exist):`, err.message);
          }
        }

        guaranteeResults.push({
          channel: channel.handle,
          channel_id: channel.id,
          date_key: dateKey,
          target: targetPosts,
          published: publishedCount,
          missing,
          status: missing === 0 ? 'guaranteed' : 'processing'
        });
      } catch (error) {
        console.error(`[Guarantee] ${channel.handle}: Error:`, error.message);
        guaranteeResults.push({
          channel: channel.handle,
          channel_id: channel.id,
          status: 'error',
          error: error.message
        });
      }
    }

    console.log(`[Guarantee] Complete: Checked ${allActiveChannels.length} channels`);

    // Get ALL READY bytes where scheduled time <= now
    const allReadyBytes = await base44.asServiceRole.entities.Byte.filter({ status: 'ready' });
    const bytesToAutoPublish = allReadyBytes.filter(byte => {
      if (!byte.planned_publish_at) return false;
      const scheduledFor = new Date(byte.planned_publish_at);
      return scheduledFor <= now;
    });

    console.log(`[Scheduler] Found ${bytesToAutoPublish.length} READY bytes due for auto-publishing`);

    // Get ALL pending posts (not just from auto-schedule channels)
    const allPendingPosts = await base44.asServiceRole.entities.ScheduledPost.filter({
      status: 'pending'
    });

    // Filter posts that are due now (within 5 min window)
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const fiveMinutesAhead = new Date(now.getTime() + 5 * 60 * 1000);

    const dueNow = allPendingPosts.filter(post => {
      const scheduledTime = new Date(post.scheduled_time);
      return scheduledTime >= fiveMinutesAgo && scheduledTime <= fiveMinutesAhead;
    });

    // Get failed posts ready for retry
    const allFailedPosts = await base44.asServiceRole.entities.ScheduledPost.filter({
      status: 'failed'
    });

    const retryablePosts = allFailedPosts.filter(post => {
      if (post.retry_count >= 1) return false; // Max 1 retry
      if (!post.next_retry_at) return false;
      const retryTime = new Date(post.next_retry_at);
      return retryTime <= now;
    });

    const postsToProcess = [...dueNow, ...retryablePosts];

    console.log(`[Scheduler] Found ${postsToProcess.length} posts to process (${dueNow.length} due, ${retryablePosts.length} retries)`);

    const results = [];

    // ===== Auto-Publish Enforcement =====
    const autoPublishResults = [];
    for (const byte of bytesToAutoPublish) {
      try {
        // Check if auto-publish is allowed
        const canPublishResponse = await base44.asServiceRole.functions.invoke('canAutoPublish', {
          byte_id: byte.id
        });

        const canPublish = canPublishResponse?.data?.canPublish;

        if (!canPublish) {
          const reason = canPublishResponse?.data?.reason || 'Unknown reason';
          console.log(`[Scheduler] Auto-publish BLOCKED for byte ${byte.id}: ${reason}`);
          autoPublishResults.push({
            byte_id: byte.id,
            status: 'blocked',
            reason
          });
          continue;
        }

        // Get channel for logging
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: byte.ai_channel_id });
        const channel = channels?.[0];
        const channelName = channel?.display_name || byte.ai_channel_id;

        // Publish the byte
        const nowIso = new Date().toISOString();
        await base44.asServiceRole.entities.Byte.update(byte.id, {
          status: 'published',
          publishedAt: nowIso,
          visibility: 'public',
          autoPublished: true
        });

        // Update channel last published time
        if (channel) {
          await base44.asServiceRole.entities.AiChannel.update(channel.id, {
            lastPublishedAt: nowIso
          });
        }

        console.log(`[Scheduler] Auto-publish triggered - Channel: ${channelName}, Byte ID: ${byte.id}, Scheduled For: ${byte.planned_publish_at}, Result: SUCCESS`);
        
        autoPublishResults.push({
          byte_id: byte.id,
          channel_name: channelName,
          channel_id: byte.ai_channel_id,
          status: 'published',
          published_at: nowIso
        });
      } catch (error) {
        console.error(`[Scheduler] Auto-publish FAILED for byte ${byte.id}:`, error.message);
        autoPublishResults.push({
          byte_id: byte.id,
          status: 'failed',
          error: error.message
        });
      }
    }

    // ===== Legacy Post Processing =====
    // Group posts by channel
    const postsByChannel = {};
    for (const post of postsToProcess) {
      if (!postsByChannel[post.channel_id]) {
        postsByChannel[post.channel_id] = [];
      }
      postsByChannel[post.channel_id].push(post);
    }

    // Process each channel's posts
    for (const [channelId, posts] of Object.entries(postsByChannel)) {
      try {
        // Get channel
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ id: channelId });
        const channel = channels[0];

        if (!channel || !channel.is_enabled) {
          console.log(`[Scheduler] Skipping disabled channel ${channelId}`);
          continue;
        }

        console.log(`[${channel.handle}] Processing ${posts.length} posts`);

        for (const post of posts) {
          try {
            // Mark as generating
            await base44.asServiceRole.entities.ScheduledPost.update(post.id, {
              status: 'generating'
            });

            // Generate content
            const generateResponse = await base44.asServiceRole.functions.invoke('generateChannelByte', {
              channelId: channel.id,
              scheduledPostId: post.id
            });

            if (generateResponse.data?.success) {
              // Mark as published
              await base44.asServiceRole.entities.ScheduledPost.update(post.id, {
                status: 'published',
                draft_id: generateResponse.data.draft_id,
                byte_id: generateResponse.data.byte_id,
                generated_at: new Date().toISOString(),
                published_at: new Date().toISOString()
              });

              // Update channel success count
              await base44.asServiceRole.entities.AiChannel.update(channel.id, {
                daily_success_count: (channel.daily_success_count || 0) + 1,
                last_published_at: new Date().toISOString()
              });

              results.push({
                channel: channel.handle,
                post_id: post.id,
                status: 'success',
                byte_id: generateResponse.data.byte_id
              });
            } else {
              throw new Error('Generation failed');
            }

          } catch (error) {
            console.error(`[${channel.handle}] Post ${post.id} failed:`, error.message);

            const retryCount = (post.retry_count || 0) + 1;
            const canRetry = retryCount < 1;

            await base44.asServiceRole.entities.ScheduledPost.update(post.id, {
              status: 'failed',
              error_message: error.message,
              retry_count: retryCount,
              next_retry_at: canRetry ? new Date(now.getTime() + 10 * 60 * 1000).toISOString() : null
            });

            // Update channel failure count
            await base44.asServiceRole.entities.AiChannel.update(channel.id, {
              daily_failure_count: (channel.daily_failure_count || 0) + 1,
              last_failure_at: new Date().toISOString()
            });

            results.push({
              channel: channel.handle,
              post_id: post.id,
              status: 'failed',
              error: error.message,
              will_retry: canRetry
            });
          }
        }

      } catch (error) {
        console.error(`[Channel ${channelId}] Processing error:`, error.message);
        results.push({
          channel_id: channelId,
          status: 'error',
          error: error.message
        });
      }
    }

    const successCount = results.filter(r => r.status === 'success').length;
    const failureCount = results.filter(r => r.status === 'failed').length;
    const autoPublishSuccessCount = autoPublishResults.filter(r => r.status === 'published').length;

    console.log(`[Scheduler] Complete: ${successCount} posts published, ${failureCount} posts failed, ${autoPublishSuccessCount} bytes auto-published`);

    return Response.json({
      success: true,
      processed_at: now.toISOString(),
      daily_guarantee: {
        channels_checked: allActiveChannels.length,
        results: guaranteeResults
      },
      posts_processed: postsToProcess.length,
      posts_published: successCount,
      posts_failed: failureCount,
      auto_publish: {
        bytes_processed: bytesToAutoPublish.length,
        bytes_published: autoPublishSuccessCount,
        results: autoPublishResults
      },
      results
    });

  } catch (error) {
    console.error('[Scheduler] Fatal error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});