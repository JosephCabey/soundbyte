import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin check
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Admin only' }, { status: 403 });
    }

    // Get today's start (UTC)
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    console.log(`[backfillTodaysBytes] Fetching published bytes from ${todayStart.toISOString()} to ${todayEnd.toISOString()}`);

    // Fetch all published bytes from today
    const bytes = await base44.asServiceRole.entities.Byte.filter({
      status: 'published',
    });

    // Filter to today's bytes
    const todayBytes = bytes.filter(b => {
      const pubTime = new Date(b.publishedAt || b.created_date);
      return pubTime >= todayStart && pubTime < todayEnd;
    });

    console.log(`[backfillTodaysBytes] Found ${todayBytes.length} published bytes from today`);

    // Check and fix issues
    let fixed = 0;
    const issues = [];

    for (const byte of todayBytes) {
      const updates = {};
      let hasIssue = false;

      // Check visibility
      if (byte.visibility !== 'public') {
        updates.visibility = 'public';
        hasIssue = true;
      }

      // Check audio_url and playback_url
      if (!byte.audio_url && byte.playback_url) {
        updates.audio_url = byte.playback_url;
        hasIssue = true;
      } else if (byte.audio_url && !byte.playback_url) {
        updates.playback_url = byte.audio_url;
        hasIssue = true;
      }

      // Check audio_ready
      if ((byte.audio_url || byte.playback_url) && !byte.audio_ready) {
        updates.audio_ready = true;
        updates.audio_status = 'ready';
        hasIssue = true;
      }

      if (hasIssue) {
        await base44.asServiceRole.entities.Byte.update(byte.id, updates);
        fixed++;
        issues.push({
          id: byte.id,
          title: byte.title,
          fixes: Object.keys(updates),
        });
      }
    }

    console.log(`[backfillTodaysBytes] Fixed ${fixed} bytes`);

    return Response.json({
      ok: true,
      total_today: todayBytes.length,
      fixed: fixed,
      issues: issues,
    });
  } catch (error) {
    console.error('[backfillTodaysBytes] Error:', error.message);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});