import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    const body = await req.json().catch(() => ({}));
    const { mode = 'run_now' } = body;

    console.log('[runSchedulerNow] Starting', { mode });

    const now = new Date();
    const twoMinutesFromNow = new Date(now.getTime() + 2 * 60 * 1000);

    // Reset stuck items (running for >30 minutes)
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
    const stuckItems = await base44.asServiceRole.entities.AiScheduleItem.filter({
      status: 'running'
    });

    for (const item of stuckItems) {
      if (new Date(item.updated_date) < thirtyMinutesAgo) {
        await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
          status: 'failed',
          error_message: 'Timed out - publishing took too long'
        });

        // Reset byte status if attached
        if (item.draft_id) {
          await base44.asServiceRole.entities.AiByteDraft.update(item.draft_id, {
            status: 'ready'
          }).catch(console.error);
        }
      }
    }

    // Find due items (scheduled_for <= now + 2 minutes OR ready to retry)
    const allDueItems = await base44.asServiceRole.entities.AiScheduleItem.filter(
      {},
      'scheduled_for',
      50
    );

    const dueItems = allDueItems.filter(item => {
      // Check if ready to retry (failed items with next_retry_at <= now)
      if (item.status === 'failed' && item.next_retry_at) {
        const retryTime = new Date(item.next_retry_at);
        return retryTime <= now;
      }

      // Check if due for first publish
      if (item.status === 'scheduled') {
        const scheduledTime = new Date(item.scheduled_for);
        return scheduledTime <= twoMinutesFromNow;
      }

      return false;
    }).slice(0, 10); // Limit to 10 per run

    if (dueItems.length === 0) {
      console.log('[runSchedulerNow] No due items');
      return Response.json({
        ok: true,
        message: 'No items due for publishing',
        publishedCount: 0,
        failedCount: 0,
        items: []
      });
    }

    console.log('[runSchedulerNow] Processing items', { count: dueItems.length });

    let publishedCount = 0;
    let failedCount = 0;
    const results = [];

    // Process sequentially
    for (const item of dueItems) {
      const statusBefore = item.status;
      let stepFailed = null;
      let errorMessage = null;
      let draftId = null;
      let byteId = null;
      let statusAfter = statusBefore;
      let channel = null;

      try {
        // Step 1: Get channel (CRITICAL: Every AI Byte must have channel context)
        stepFailed = 'fetch_channel';
        const channels = await base44.asServiceRole.entities.AiChannel.filter({ 
          id: item.channel_id 
        });
        channel = channels[0];

        if (!channel) {
          errorMessage = 'CHANNEL_REQUIRED: Channel not found - every AI Byte must be tied to a channel';
          console.error('[runSchedulerNow] Channel not found', { 
            channel_id: item.channel_id, 
            item_id: item.id 
          });
          await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
            status: 'failed',
            error_message: errorMessage
          });
          statusAfter = 'failed';
          failedCount++;
          results.push({
            scheduleItemId: item.id,
            channelId: item.channel_id,
            channelHandle: 'unknown',
            channelName: 'unknown',
            scheduledFor: item.scheduled_for,
            statusBefore,
            statusAfter,
            stepFailed,
            errorMessage,
            draftId: null,
            byteId: null
          });
          continue;
        }

        if (!channel.is_enabled || !channel.auto_schedule_enabled) {
          errorMessage = 'Channel not active or auto-schedule disabled';
          await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
            status: 'skipped',
            error_message: errorMessage
          });
          statusAfter = 'skipped';
          results.push({
            scheduleItemId: item.id,
            channelId: item.channel_id,
            channelHandle: channel.handle,
            channelName: channel.display_name,
            scheduledFor: item.scheduled_for,
            statusBefore,
            statusAfter,
            stepFailed,
            errorMessage,
            draftId: null,
            byteId: null
          });
          continue;
        }

        console.log('[runSchedulerNow] Processing scheduled job for channel', {
          channel_id: channel.id,
          channel_handle: channel.handle,
          channel_name: channel.display_name,
          scheduled_for: item.scheduled_for,
          schedule_item_id: item.id
        });

        // Step 2: Set job to running
        stepFailed = 'update_status_running';
        await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
          status: 'running'
        });
        statusAfter = 'running';

        // Step 3: Find next ready byte for this channel (FIFO by generatedAt)
        stepFailed = 'find_ready_byte';
        const readyBytes = await base44.asServiceRole.entities.AiByteDraft.filter({
          channel_id: channel.id,
          status: 'ready'
        }, 'generatedAt', 1);

        let selectedByte = readyBytes[0];

        // If no ready bytes, check if we should generate one
        if (!selectedByte) {
          if (channel.auto_publish_enabled) {
            // Generate new byte for this slot
            stepFailed = 'generate_content';
            console.log('[runSchedulerNow] No ready bytes - generating new one', {
              channel_id: channel.id,
              schedule_item_id: item.id
            });

            const generateResponse = await base44.asServiceRole.functions.invoke(
              'generateChannelByte',
              { channelId: channel.id, scheduledItemId: item.id }
            );

            if (!generateResponse.data?.ok && !generateResponse.data?.success) {
              throw new Error(generateResponse.data?.message || 'Generation failed');
            }

            draftId = generateResponse.data.draftId || generateResponse.data.draft_id;
            if (!draftId) {
              throw new Error('No draft_id returned from generation');
            }

            // Fetch the generated draft
            const newDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({ id: draftId });
            selectedByte = newDrafts[0];

            if (!selectedByte) {
              throw new Error('Generated draft not found');
            }
          } else {
            // No inventory and auto-publish is off - skip this slot
            errorMessage = 'No inventory available to publish';
            console.log('[runSchedulerNow] Skipping - no inventory', {
              channel_id: channel.id,
              schedule_item_id: item.id
            });
            
            await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
              status: 'skipped',
              error_message: errorMessage
            });
            statusAfter = 'skipped';
            
            results.push({
              scheduleItemId: item.id,
              channelId: item.channel_id,
              channelHandle: channel.handle,
              channelName: channel.display_name,
              scheduledFor: item.scheduled_for,
              statusBefore,
              statusAfter,
              stepFailed: 'no_inventory',
              errorMessage,
              draftId: null,
              byteId: null
            });
            continue;
          }
        }

        draftId = selectedByte.id;

        console.log('[runSchedulerNow] Selected byte for publishing', {
          draft_id: draftId,
          title: selectedByte.title,
          generated_at: selectedByte.generatedAt
        });

        // Step 4: Update schedule item with selected byte
        stepFailed = 'update_draft_id';
        await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
          draft_id: draftId
        });

        // Step 5: Set byte to publishing status
        stepFailed = 'set_byte_publishing';
        await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
          status: 'publishing',
          scheduled_for: item.scheduled_for
        });

        // Step 6: Publish the byte
        stepFailed = 'publish_byte';
        const publishResponse = await base44.asServiceRole.functions.invoke(
          'publishAiByte',
          { draft_id: draftId }
        );

        if (!publishResponse.data?.ok && !publishResponse.data?.success) {
          const errorMsg = publishResponse.data?.message || 'Publish failed';
          const errorCode = publishResponse.data?.code || 'UNKNOWN';

          // Check if this is a validation error (byte problem) or transient error
          const isValidationError = errorCode.includes('VALIDATION') || 
                                   errorCode.includes('MISSING') ||
                                   errorMsg.toLowerCase().includes('missing') ||
                                   errorMsg.toLowerCase().includes('invalid');

          if (isValidationError) {
            // Byte is invalid - mark byte as failed
            await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
              status: 'failed',
              editor_notes: `Publish failed: ${errorMsg}`
            });
          } else {
            // Transient error - return byte to ready for retry
            await base44.asServiceRole.entities.AiByteDraft.update(draftId, {
              status: 'ready'
            });
          }

          throw new Error(errorMsg);
        }

        byteId = publishResponse.data.byteId || publishResponse.data.byte_id;
        if (!byteId) {
          throw new Error('No byte_id returned from publish');
        }

        // Step 7: Mark schedule item as succeeded
        stepFailed = 'update_status_succeeded';
        await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
          status: 'succeeded',
          byte_id: byteId
        });
        statusAfter = 'succeeded';

        // Step 8: Update channel stats
        stepFailed = 'update_channel_stats';
        await base44.asServiceRole.entities.AiChannel.update(channel.id, {
          last_generated_at: new Date().toISOString(),
          last_published_at: new Date().toISOString(),
          last_run_status: 'success',
          daily_success_count: (channel.daily_success_count || 0) + 1
        });

        publishedCount++;

        console.log('[runSchedulerNow] Successfully published', { 
          scheduleItemId: item.id,
          channel: channel.handle,
          channel_name: channel.display_name,
          byte_id: byteId,
          draft_id: draftId
        });

        results.push({
          scheduleItemId: item.id,
          channelId: item.channel_id,
          channelHandle: channel.handle,
          channelName: channel.display_name,
          scheduledFor: item.scheduled_for,
          statusBefore,
          statusAfter,
          stepFailed: null,
          errorMessage: null,
          draftId,
          byteId
        });



      } catch (itemError) {
        errorMessage = itemError.message;
        console.error('[runSchedulerNow] Item error', { 
          scheduleItemId: item.id,
          stepFailed,
          error: errorMessage,
          stack: itemError.stack
        });

        // Calculate retry logic
        const retryCount = (item.retry_count || 0) + 1;
        const maxRetries = 3;
        
        let nextStatus = 'failed';
        let nextRetryAt = null;
        
        if (retryCount <= maxRetries) {
          // Calculate backoff: 2 min, 10 min, 30 min
          const backoffMinutes = retryCount === 1 ? 2 : retryCount === 2 ? 10 : 30;
          nextRetryAt = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();
          
          console.log('[runSchedulerNow] Scheduling retry', {
            schedule_item_id: item.id,
            retry_count: retryCount,
            backoff_minutes: backoffMinutes,
            next_retry_at: nextRetryAt
          });
        } else {
          console.log('[runSchedulerNow] Max retries exceeded', {
            schedule_item_id: item.id,
            retry_count: retryCount
          });
        }

        // Update schedule item with retry logic
        try {
          await base44.asServiceRole.entities.AiScheduleItem.update(item.id, {
            status: nextStatus,
            error_message: errorMessage,
            retry_count: retryCount,
            next_retry_at: nextRetryAt
          });
          statusAfter = nextStatus;
        } catch (updateError) {
          console.error('[runSchedulerNow] Failed to update item status', { 
            scheduleItemId: item.id,
            error: updateError.message 
          });
        }

        // Update channel status
        try {
          if (channel) {
            await base44.asServiceRole.entities.AiChannel.update(item.channel_id, {
              last_run_status: 'failed',
              last_failure_at: new Date().toISOString(),
              daily_failure_count: (channel.daily_failure_count || 0) + 1
            });
          }
        } catch (channelUpdateError) {
          console.error('[runSchedulerNow] Failed to update channel', { 
            error: channelUpdateError.message 
          });
        }

        failedCount++;
        results.push({
          scheduleItemId: item.id,
          channelId: item.channel_id,
          channelHandle: channel?.handle || 'unknown',
          channelName: channel?.display_name || 'unknown',
          scheduledFor: item.scheduled_for,
          statusBefore,
          statusAfter,
          stepFailed,
          errorMessage,
          draftId,
          byteId,
          retryCount: retryCount,
          nextRetryAt: nextRetryAt
        });
      }

      // Small delay between publishes
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    const summary = {
      ok: true,
      code: 'OK',
      message: `Published ${publishedCount}, Failed ${failedCount}`,
      attemptedCount: dueItems.length,
      publishedCount,
      failedCount,
      results
    };

    console.log('[runSchedulerNow] Complete', summary);

    return Response.json(summary);

  } catch (error) {
    console.error('[runSchedulerNow] Error', { 
      error: error.message, 
      stack: error.stack 
    });
    
    return Response.json({
      ok: false,
      code: 'INTERNAL_ERROR',
      message: error.message
    }, { status: 500 });
  }
});