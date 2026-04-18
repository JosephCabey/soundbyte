import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    
    const { draft_id, run_at, schedule_run_id } = await req.json();

    // Create one-time automation
    const result = await base44.asServiceRole.functions.invoke('createAutomation', {
      automation_type: 'scheduled',
      name: `Publish Draft ${draft_id.slice(0, 8)}`,
      function_name: 'publishDraftNow',
      function_args: { draft_id, schedule_run_id },
      schedule_mode: 'one-time',
      one_time_date: run_at,
      is_active: true,
    });

    return Response.json({
      ok: true,
      id: result.data?.id,
    });
  } catch (error) {
    console.error('[createScheduledPublish] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});