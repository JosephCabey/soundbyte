import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    const { draft_id, publish_at, schedule_run_id } = await req.json();

    if (!draft_id || !publish_at) {
      return Response.json({ error: 'draft_id and publish_at required' }, { status: 400 });
    }

    const publishTime = new Date(publish_at);
    const now = new Date();

    if (publishTime <= now) {
      return Response.json({ error: 'publish_at must be in the future' }, { status: 400 });
    }

    // Create automation to publish at exact time
    const automation = await base44.asServiceRole.functions.invoke('createScheduledPublish', {
      draft_id,
      run_at: publish_at,
      schedule_run_id,
    });

    return Response.json({
      ok: true,
      automation_id: automation.data?.id,
      scheduled_for: publish_at,
    });
  } catch (error) {
    console.error('[scheduleDraftPublish] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});