import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    console.log('🔧 [watchdog] Starting audio finalization watchdog...');

    // Find bytes stuck in processing for more than 3 minutes
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    
    const processingBytes = await base44.asServiceRole.entities.Byte.filter({
      audio_status: 'processing',
    });

    const timedOutBytes = processingBytes.filter(b => 
      b.audio_updated_at && b.audio_updated_at < threeMinutesAgo
    );

    const results = {
      checked: processingBytes.length,
      timed_out: timedOutBytes.length,
      retried: 0,
      failed: 0,
      errors: [],
    };

    for (const byte of timedOutBytes) {
      try {
        const attempts = byte.audio_attempts || 0;
        
        if (attempts < 3) {
          // Retry finalization
          console.log(`🔧 [retry] Retrying finalization for byte ${byte.id} (attempt ${attempts + 1})`);
          
          await base44.asServiceRole.functions.invoke('finalizeAudio', {
            audioUrl: byte.audio_url || byte.audio_file_url,
            byteId: byte.id,
          });
          
          results.retried++;
        } else {
          // Mark as failed after 3 attempts
          console.log(`🔧 [failed] Marking byte ${byte.id} as failed after ${attempts} attempts`);
          
          await base44.asServiceRole.entities.Byte.update(byte.id, {
            audio_status: 'failed',
            audio_error: 'Finalization timed out after 3 attempts',
            audio_updated_at: new Date().toISOString(),
            audio_lock: false,
            audio_lock_at: null,
          });
          
          results.failed++;
        }
      } catch (error) {
        console.error(`🔧 [error] Failed to process byte ${byte.id}:`, error);
        results.errors.push({
          byte_id: byte.id,
          error: error.message,
        });
      }
    }

    console.log('🔧 [watchdog] Watchdog complete:', results);

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('🔧 [watchdog] Watchdog failed:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});