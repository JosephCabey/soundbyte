import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    // Admin-only function
    const user = await base44.auth.me().catch(() => null);
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    console.log('[autoGenerateTick] Starting tick at', new Date().toISOString());

    // Fetch all channels with auto-generate enabled
    const channels = await base44.asServiceRole.entities.AiChannel.filter({
      auto_generate_enabled: true,
      is_enabled: true
    });

    console.log(`[autoGenerateTick] Found ${channels.length} active auto-generate channels`);

    const results = [];
    const MAX_PER_TICK = 2;

    for (const channel of channels) {
      const channelResult = {
        channel_id: channel.id,
        channel_name: channel.display_name,
        target_daily: channel.target_daily || 5,
        generated: 0,
        skipped: false,
        error: null
      };

      try {
        const timezone = channel.timezone || 'America/Chicago';
        const now = new Date();
        
        // Get today's boundaries in channel timezone
        const todayStart = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
        todayStart.setHours(0, 0, 0, 0);
        const todayStartUTC = new Date(todayStart.toLocaleString('en-US', { timeZone: 'UTC' }));
        
        // Count drafts created today (exclude deleted/failed)
        const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({
          channel_id: channel.id,
          status: { $nin: ['deleted'] }
        });
        
        const draftsToday = allDrafts.filter(d => {
          const createdAt = new Date(d.created_date || d.generatedAt);
          return createdAt >= todayStartUTC;
        });
        
        const draftsCreatedToday = draftsToday.length;
        const targetDaily = channel.target_daily || 5;
        const remaining = Math.max(targetDaily - draftsCreatedToday, 0);
        
        channelResult.drafts_today = draftsCreatedToday;
        channelResult.remaining = remaining;

        console.log(`[autoGenerateTick] Channel ${channel.display_name}: ${draftsCreatedToday}/${targetDaily} drafts today, ${remaining} remaining`);

        if (remaining === 0) {
          channelResult.skipped = true;
          channelResult.skip_reason = 'Target already met';
          results.push(channelResult);
          continue;
        }

        // Check if we're in a valid time window
        const generationMode = channel.generation_mode || 'scheduled';
        const timeWindows = channel.time_windows || [];
        
        if (generationMode === 'scheduled' && timeWindows.length > 0) {
          const localTimeStr = now.toLocaleTimeString('en-US', { 
            timeZone: timezone, 
            hour12: false, 
            hour: '2-digit', 
            minute: '2-digit' 
          });
          
          const [currentHour, currentMin] = localTimeStr.split(':').map(Number);
          const currentMinutes = currentHour * 60 + currentMin;
          
          let inWindow = false;
          for (const window of timeWindows) {
            const [startHour, startMin] = window.start.split(':').map(Number);
            const [endHour, endMin] = window.end.split(':').map(Number);
            const startMinutes = startHour * 60 + startMin;
            const endMinutes = endHour * 60 + endMin;
            
            if (currentMinutes >= startMinutes && currentMinutes < endMinutes) {
              inWindow = true;
              break;
            }
          }
          
          if (!inWindow) {
            channelResult.skipped = true;
            channelResult.skip_reason = 'Outside time windows';
            results.push(channelResult);
            continue;
          }
        }

        // Generate drafts (limit to MAX_PER_TICK)
        const toGenerate = Math.min(remaining, MAX_PER_TICK);
        
        console.log(`[autoGenerateTick] Generating ${toGenerate} drafts for ${channel.display_name}`);
        
        for (let i = 0; i < toGenerate; i++) {
          try {
            const response = await base44.asServiceRole.functions.invoke('generateChannelByte', {
              channelId: channel.id
            });
            
            if (response.data?.ok) {
              channelResult.generated++;
            } else {
              throw new Error(response.data?.error || 'Generation failed');
            }
          } catch (genError) {
            console.error(`[autoGenerateTick] Generation error for ${channel.display_name}:`, genError.message);
            channelResult.error = genError.message;
            break; // Stop generating for this channel on first error
          }
        }

        // Update channel metadata
        await base44.asServiceRole.entities.AiChannel.update(channel.id, {
          last_generation_check_at: now.toISOString(),
          last_generation_run_at: channelResult.generated > 0 ? now.toISOString() : channel.last_generation_run_at,
          last_generation_error: channelResult.error || null
        });

      } catch (error) {
        console.error(`[autoGenerateTick] Error processing channel ${channel.display_name}:`, error);
        channelResult.error = error.message;
        
        // Update error in channel
        await base44.asServiceRole.entities.AiChannel.update(channel.id, {
          last_generation_check_at: new Date().toISOString(),
          last_generation_error: error.message
        }).catch(console.error);
      }

      results.push(channelResult);
    }

    const totalGenerated = results.reduce((sum, r) => sum + r.generated, 0);
    const totalErrors = results.filter(r => r.error).length;

    console.log(`[autoGenerateTick] Complete. Generated ${totalGenerated} drafts across ${channels.length} channels. ${totalErrors} errors.`);

    return Response.json({
      ok: true,
      tick_time: new Date().toISOString(),
      channels_processed: channels.length,
      total_generated: totalGenerated,
      total_errors: totalErrors,
      results
    });

  } catch (error) {
    console.error('[autoGenerateTick] Fatal error:', error);
    return Response.json({ 
      ok: false, 
      error: error.message 
    }, { status: 500 });
  }
});