import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Fetch the global integrations setting
    const settings = await base44.asServiceRole.entities.AppSettings.filter({
      setting_key: 'integrations_enabled'
    });

    if (settings.length === 0) {
      // Default to enabled if setting doesn't exist
      return Response.json({ ok: true, enabled: true });
    }

    const setting = settings[0];
    const enabled = setting.integrations_enabled !== false;

    return Response.json({ ok: true, enabled });
  } catch (error) {
    console.error('[checkIntegrationsEnabled]', error);
    // Fail open - allow integrations if check fails
    return Response.json({ ok: false, enabled: true, error: error.message });
  }
});