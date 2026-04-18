import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Require founder/admin role
    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Forbidden: Admin/Founder access required' }, { status: 403 });
    }

    const { byteIds = [] } = await req.json();

    console.log(`↩️ [undoCrossPostCleanup] Restoring ${byteIds.length} bytes`);

    const results = {
      totalRestored: 0,
      failures: []
    };

    for (const byteId of byteIds) {
      try {
        // Restore byte by clearing deleted_at and restoring status
        const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
        if (bytes.length === 0) {
          results.failures.push({
            byteId,
            error: 'Byte not found (may have been hard-deleted)'
          });
          continue;
        }

        const byte = bytes[0];
        if (!byte.deleted_at) {
          results.failures.push({
            byteId,
            error: 'Byte was not soft-deleted'
          });
          continue;
        }

        await base44.asServiceRole.entities.Byte.update(byteId, {
          deleted_at: null,
          status: 'published'
        });

        results.totalRestored++;
        console.log(`✅ Restored byte ${byteId}`);
      } catch (error) {
        console.error(`❌ Failed to restore byte ${byteId}:`, error);
        results.failures.push({
          byteId,
          error: error.message
        });
      }
    }

    console.log(`✅ Restore complete: ${results.totalRestored} restored, ${results.failures.length} failures`);

    return Response.json({
      ok: true,
      totalRestored: results.totalRestored,
      failures: results.failures,
    });
  } catch (error) {
    console.error('Error in undoCrossPostCleanup:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});