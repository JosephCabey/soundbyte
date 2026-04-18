import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin only
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const enabled = body.enabled;

    if (typeof enabled !== 'boolean') {
      return Response.json({ error: 'enabled must be a boolean' }, { status: 400 });
    }

    // Fetch or create the setting
    const settings = await base44.asServiceRole.entities.AppSettings.filter({
      setting_key: 'integrations_enabled'
    });

    let result;
    if (settings.length > 0) {
      // Update existing
      result = await base44.asServiceRole.entities.AppSettings.update(settings[0].id, {
        integrations_enabled: enabled,
        last_updated_by: user.email,
        value: JSON.stringify({ enabled })
      });
    } else {
      // Create new
      result = await base44.asServiceRole.entities.AppSettings.create({
        setting_key: 'integrations_enabled',
        category: 'system',
        value: JSON.stringify({ enabled }),
        integrations_enabled: enabled,
        last_updated_by: user.email
      });
    }

    return Response.json({
      ok: true,
      enabled,
      updatedAt: new Date().toISOString(),
      updatedBy: user.email
    });
  } catch (error) {
    console.error('[updateIntegrationsToggle]', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});