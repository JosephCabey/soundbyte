import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    console.log('[processScheduleSlots] Starting slot processor');

    // Get all scheduled slots that are due
    const now = new Date();
    const allSlots = await base44.asServiceRole.entities.ScheduleSlot.filter({
      slot_status: 'scheduled',
    });

    const dueSlots = allSlots.filter(slot => {
      const runAt = new Date(slot.run_at);
      return runAt <= now;
    });

    if (dueSlots.length === 0) {
      console.log('[processScheduleSlots] No due slots');
      return Response.json({
        ok: true,
        processed: 0,
        message: 'No slots due for processing',
      });
    }

    console.log('[processScheduleSlots] Processing slots', { count: dueSlots.length });

    const results = [];

    for (const slot of dueSlots) {
      try {
        // Set to running
        await base44.asServiceRole.entities.ScheduleSlot.update(slot.id, {
          slot_status: 'running',
        });

        // Generate byte
        console.log('[processScheduleSlots] Generating byte', { 
          slot_id: slot.id, 
          channel_id: slot.channel_id 
        });

        const response = await base44.functions.invoke('generateChannelByte', {
          channelId: slot.channel_id,
        });

        if (response.data?.ok && response.data?.draft_id) {
          // Success
          await base44.asServiceRole.entities.ScheduleSlot.update(slot.id, {
            slot_status: 'success',
            generated_draft_id: response.data.draft_id,
          });

          results.push({
            slot_id: slot.id,
            status: 'success',
            draft_id: response.data.draft_id,
          });

          // Check if auto-publish is enabled
          const channels = await base44.asServiceRole.entities.AiChannel.filter({ 
            id: slot.channel_id 
          });
          const channel = channels[0];

          if (channel?.auto_publish_enabled) {
            console.log('[processScheduleSlots] Auto-publishing draft', { 
              draft_id: response.data.draft_id 
            });

            const publishResponse = await base44.functions.invoke('publishAiByte', {
              draft_id: response.data.draft_id,
            });

            if (publishResponse.data?.ok) {
              console.log('[processScheduleSlots] Published successfully');
            }
          }
        } else {
          throw new Error(response.data?.message || 'Generation failed');
        }
      } catch (error) {
        console.error('[processScheduleSlots] Slot failed', { 
          slot_id: slot.id, 
          error: error.message 
        });

        await base44.asServiceRole.entities.ScheduleSlot.update(slot.id, {
          slot_status: 'failed',
          error_message: error.message,
        });

        results.push({
          slot_id: slot.id,
          status: 'failed',
          error: error.message,
        });
      }
    }

    const successCount = results.filter(r => r.status === 'success').length;
    const failedCount = results.filter(r => r.status === 'failed').length;

    console.log('[processScheduleSlots] Complete', { 
      total: dueSlots.length, 
      success: successCount, 
      failed: failedCount 
    });

    return Response.json({
      ok: true,
      processed: dueSlots.length,
      success: successCount,
      failed: failedCount,
      results,
    });

  } catch (error) {
    console.error('[processScheduleSlots] Error', { error: error.message, stack: error.stack });
    return Response.json({ 
      ok: false, 
      error: error.message 
    }, { status: 500 });
  }
});