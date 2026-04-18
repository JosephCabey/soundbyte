import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    const body = await req.json();
    const { channelId } = body;

    if (!channelId) {
      return Response.json({
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'channelId required'
      }, { status: 400 });
    }

    console.log('[publishNextForChannel] Starting', { channelId });

    const now = new Date();
    const tenMinutesFromNow = new Date(now.getTime() + 10 * 60 * 1000);

    // Find next queued item
    const allItems = await base44.asServiceRole.entities.AiScheduleItem.filter(
      { channel_id: channelId },
      'scheduled_for',
      20
    );

    const nextItem = allItems.find(item => {
      const scheduledTime = new Date(item.scheduled_for);
      return item.status === 'queued' && scheduledTime <= tenMinutesFromNow;
    });

    if (!nextItem) {
      return Response.json({
        ok: true,
        message: 'No queued items ready to publish',
        published: false
      });
    }

    // Use scheduler to publish this one item
    const response = await base44.asServiceRole.functions.invoke('runSchedulerNow', { 
      mode: 'run_now' 
    });

    return Response.json({
      ok: true,
      message: 'Published next item',
      published: true,
      schedulerResponse: response.data
    });

  } catch (error) {
    console.error('[publishNextForChannel] Error', { 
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