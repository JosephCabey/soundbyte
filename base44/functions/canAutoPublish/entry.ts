import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { byte_id } = body;

    if (!byte_id) {
      return Response.json({ error: 'byte_id required' }, { status: 400 });
    }

    // Fetch the byte
    const byte = await base44.asServiceRole.entities.Byte.get(byte_id);
    if (!byte) {
      return Response.json({ canPublish: false, reason: 'byte not found' }, { status: 404 });
    }

    // Fetch app settings
    const settings = await base44.asServiceRole.entities.AppSettings.list();
    const appSettings = settings?.[0] || {};

    const now = new Date();
    const scheduledFor = byte.planned_publish_at ? new Date(byte.planned_publish_at) : null;

    // Rule 1: Auto-publish must be enabled
    if (!appSettings.autoPublishAIBytes) {
      return Response.json({
        canPublish: false,
        reason: 'autoPublishAIBytes is disabled'
      });
    }

    // Rule 2: Human approval must be OFF
    if (appSettings.requireHumanApproval) {
      return Response.json({
        canPublish: false,
        reason: 'requireHumanApproval is enabled'
      });
    }

    // Rule 3: Byte must be READY
    if (byte.status !== 'ready') {
      return Response.json({
        canPublish: false,
        reason: `byte status is ${byte.status}, not ready`
      });
    }

    // Rule 4: Scheduled time must be now or in the past (if specified)
    if (scheduledFor && scheduledFor > now) {
      return Response.json({
        canPublish: false,
        reason: `scheduled for ${scheduledFor.toISOString()}, not yet time`
      });
    }

    // All checks passed
    return Response.json({
      canPublish: true,
      byte_id,
      app_settings: {
        autoPublishAIBytes: appSettings.autoPublishAIBytes,
        requireHumanApproval: appSettings.requireHumanApproval
      }
    });
  } catch (error) {
    console.error('[canAutoPublish] Error:', error.message);
    return Response.json({ canPublish: false, error: error.message }, { status: 500 });
  }
});