import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Global scheduler: checks all active channels every 15 minutes
 * Ensures snapshots exist, generates missing drafts, publishes on time
 */
Deno.serve(async (req) => {
  const startTime = new Date();
  console.log(`[autoPublishCheck] Scheduler starting at ${startTime.toISOString()}`);

  try {
    const base44 = createClientFromRequest(req);

    // Fetch all active channels
    const channels = await base44.asServiceRole.entities.AiChannel.filter({
      active: true
    });

    console.log(`[autoPublishCheck] Found ${channels.length} active channels`);

    const results = {
      total_channels: channels.length,
      processed: 0,
      snapshots_ensured: 0,
      enforcement_runs: 0,
      publish_runs: 0,
      errors: []
    };

    // Process each channel
    for (const channel of channels) {
      try {
        console.log(`[autoPublishCheck] Processing ${channel.handle}...`);

        // 1. Ensure snapshot
        try {
          await base44.asServiceRole.functions.invoke('ensureDailyScheduleSnapshot', {
            channel_id: channel.id
          });
          results.snapshots_ensured++;
        } catch (error) {
          console.error(`[autoPublishCheck] Snapshot failed for ${channel.handle}:`, error.message);
          results.errors.push({
            channel: channel.handle,
            step: 'ensureDailyScheduleSnapshot',
            error: error.message
          });
        }

        // 2. Enforce generation
        try {
          await base44.asServiceRole.functions.invoke('enforceDailyGeneration', {
            channel_id: channel.id
          });
          results.enforcement_runs++;
        } catch (error) {
          console.error(`[autoPublishCheck] Enforcement failed for ${channel.handle}:`, error.message);
          results.errors.push({
            channel: channel.handle,
            step: 'enforceDailyGeneration',
            error: error.message
          });
        }

        // 3. Execute publish
        try {
          await base44.asServiceRole.functions.invoke('executeAutoPublish', {
            channel_id: channel.id
          });
          results.publish_runs++;
        } catch (error) {
          console.error(`[autoPublishCheck] Publish failed for ${channel.handle}:`, error.message);
          results.errors.push({
            channel: channel.handle,
            step: 'executeAutoPublish',
            error: error.message
          });
        }

        results.processed++;
        console.log(`[autoPublishCheck] ${channel.handle} complete`);
      } catch (error) {
        console.error(`[autoPublishCheck] Unexpected error for ${channel.handle}:`, error.message);
        results.errors.push({
          channel: channel.handle,
          step: 'overall',
          error: error.message
        });
      }
    }

    // Store run timestamp (update or create global setting)
    try {
      const endTime = new Date();
      const settings = await base44.asServiceRole.entities.AppSettings.filter({
        setting_key: 'auto_publish_check'
      });

      if (settings.length > 0) {
        await base44.asServiceRole.entities.AppSettings.update(settings[0].id, {
          last_auto_run_at: startTime.toISOString(),
          next_auto_run_at: new Date(endTime.getTime() + 15 * 60000).toISOString(),
          last_run_details: JSON.stringify(results)
        });
      } else {
        await base44.asServiceRole.entities.AppSettings.create({
          setting_key: 'auto_publish_check',
          last_auto_run_at: startTime.toISOString(),
          next_auto_run_at: new Date(endTime.getTime() + 15 * 60000).toISOString(),
          last_run_details: JSON.stringify(results)
        });
      }
    } catch (error) {
      console.error('[autoPublishCheck] Failed to update settings:', error.message);
    }

    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();

    console.log(`[autoPublishCheck] Completed in ${duration}ms`);
    console.log(`[autoPublishCheck] Results:`, JSON.stringify(results, null, 2));

    return Response.json({
      success: true,
      started_at: startTime.toISOString(),
      ended_at: endTime.toISOString(),
      duration_ms: duration,
      ...results
    });
  } catch (error) {
    console.error('[autoPublishCheck] Fatal error:', error.message);
    return Response.json({
      success: false,
      error: error.message,
      started_at: startTime.toISOString()
    }, { status: 500 });
  }
});