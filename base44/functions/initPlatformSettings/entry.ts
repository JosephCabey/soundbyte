import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Check if PlatformSettings singleton exists
    const existing = await base44.asServiceRole.entities.PlatformSettings.list();

    if (existing.length > 0) {
      console.log('[initPlatformSettings] Settings already exist');
      return Response.json({ ok: true, created: false, settings: existing[0] });
    }

    // Create singleton record with defaults
    const settings = await base44.asServiceRole.entities.PlatformSettings.create({
      inviteOnlyMode: false,
      allowWaitlist: true,
      updatedAt: new Date().toISOString(),
    });

    console.log('[initPlatformSettings] Settings created');
    return Response.json({ ok: true, created: true, settings });
  } catch (error) {
    console.error('[initPlatformSettings] Error:', error.message);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});