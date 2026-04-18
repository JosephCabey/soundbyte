import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    let logs = '=== AI SCHEDULER RUN ===\n';
    logs += `Timestamp: ${new Date().toISOString()}\n\n`;

    // Get all active channels
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ 
      is_enabled: true 
    });

    logs += `Found ${channels.length} active channels\n`;

    const results = [];

    for (const channel of channels) {
      logs += `\n--- ${channel.display_name} (@${channel.handle}) ---\n`;

      // Check cadence rules
      const now = new Date();
      const lastRun = channel.last_run_at ? new Date(channel.last_run_at) : null;
      
      let shouldRun = false;
      let reason = '';

      if (!lastRun) {
        shouldRun = true;
        reason = 'First run';
      } else if (channel.cadence === 'hourly') {
        const hoursSinceLastRun = (now - lastRun) / (1000 * 60 * 60);
        if (hoursSinceLastRun >= 1) {
          shouldRun = true;
          reason = `${hoursSinceLastRun.toFixed(1)}h since last run`;
        }
      } else if (channel.cadence === 'daily') {
        const daysSinceLastRun = (now - lastRun) / (1000 * 60 * 60 * 24);
        if (daysSinceLastRun >= 1) {
          shouldRun = true;
          reason = `${daysSinceLastRun.toFixed(1)}d since last run`;
        }
      } else if (channel.cadence === 'breaking') {
        // Check for new news items
        const recentNews = await base44.asServiceRole.entities.NewsSourceItem.filter(
          { channel_id: channel.id },
          '-fetched_at',
          5
        );
        const latestNews = recentNews[0];
        if (latestNews && (!lastRun || new Date(latestNews.fetched_at) > lastRun)) {
          shouldRun = true;
          reason = 'New breaking news detected';
        }
      }

      // Check daily limit
      if (shouldRun) {
        const today = now.toISOString().split('T')[0];
        const todayBytes = await base44.asServiceRole.entities.Byte.filter({
          user_id: `ai-${channel.handle}@soundbyte.ai`
        });
        const todayCount = todayBytes.filter(b => 
          b.created_date?.startsWith(today)
        ).length;

        if (todayCount >= channel.max_posts_per_day) {
          shouldRun = false;
          reason = `Daily limit reached (${todayCount}/${channel.max_posts_per_day})`;
        }
      }

      logs += `Should run: ${shouldRun} - ${reason}\n`;

      if (shouldRun) {
        logs += `▶️ Triggering pipeline for ${channel.display_name}...\n`;
        
        try {
          const pipelineResponse = await base44.functions.invoke('runAiChannelPipeline', {
            channel_id: channel.id
          });

          results.push({
            channel: channel.display_name,
            status: pipelineResponse.data.success ? 'success' : 'failed',
            message: pipelineResponse.data.message || 'Completed'
          });

          // Update last_run_at
          await base44.asServiceRole.entities.AiChannel.update(channel.id, {
            last_run_at: now.toISOString()
          });

          logs += `✅ Pipeline completed\n`;
        } catch (error) {
          results.push({
            channel: channel.display_name,
            status: 'error',
            message: error.message
          });
          logs += `❌ Pipeline error: ${error.message}\n`;
        }
      } else {
        results.push({
          channel: channel.display_name,
          status: 'skipped',
          message: reason
        });
      }
    }

    logs += `\n=== SCHEDULER COMPLETE ===\n`;
    logs += `Total channels checked: ${channels.length}\n`;
    logs += `Pipelines triggered: ${results.filter(r => r.status === 'success').length}\n`;

    return Response.json({ 
      success: true,
      results,
      logs 
    });

  } catch (error) {
    return Response.json({ 
      success: false, 
      error: error.message
    }, { status: 500 });
  }
});