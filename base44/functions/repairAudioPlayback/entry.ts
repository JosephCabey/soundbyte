import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('🔧 [repair] Starting audio playback repair...');

    // Find published bytes with broken or missing audio
    const allBytes = await base44.asServiceRole.entities.Byte.filter({
      status: 'published',
    });

    // Two categories:
    // 1. Bytes with audio URL but missing playback_url (need transcoding)
    // 2. Bytes with no audio_url but have script_text (need TTS regeneration)
    const bytesWithAudio = allBytes.filter(b => 
      !b.playback_url && 
      (b.audio_url || b.audio_file_url || b.merged_audio_url || b.temp_audio_url) && 
      !b.deleted_at
    );

    const bytesNeedingTTS = allBytes.filter(b => 
      !b.audio_url && 
      !b.playback_url &&
      b.script_text &&
      b.script_text.trim().length > 0 &&
      !b.deleted_at
    );

    const bytesNeedingRepair = [...bytesWithAudio, ...bytesNeedingTTS];

    console.log(`🔧 [repair] Found ${bytesNeedingRepair.length} bytes needing repair`);
    console.log(`  - ${bytesWithAudio.length} with audio (need transcoding)`);
    console.log(`  - ${bytesNeedingTTS.length} without audio (need TTS regeneration)`);

    const results = {
      total: bytesNeedingRepair.length,
      queued: 0,
      regenerated: 0,
      failed: 0,
      details: [],
    };

    // Process in batches of 5 (TTS is slower)
    const BATCH_SIZE = 5;
    for (let i = 0; i < bytesNeedingRepair.length; i += BATCH_SIZE) {
      const batch = bytesNeedingRepair.slice(i, i + BATCH_SIZE);
      
      await Promise.all(batch.map(async (byte) => {
        try {
          // Check if byte has audio URL (just needs transcoding)
          const audioUrl = byte.audio_url || byte.audio_file_url || byte.merged_audio_url || byte.temp_audio_url;
          
          if (audioUrl) {
            // Has audio, just needs transcoding
            console.log(`🔧 [repair] Queuing finalize for byte ${byte.id}`);
            
            await base44.asServiceRole.functions.invoke('finalizeAudio', {
              audioUrl: audioUrl,
              byteId: byte.id,
            });

            results.queued++;
            results.details.push({
              byte_id: byte.id,
              title: byte.title,
              status: 'queued_transcode',
            });
          } else if (byte.script_text && byte.script_text.trim().length > 0) {
            // No audio, regenerate with Google TTS
            console.log(`🔧 [repair] Regenerating audio for byte ${byte.id} with Google TTS`);
            
            await base44.asServiceRole.functions.invoke('generateByteAudio', {
              byteId: byte.id,
            });

            results.regenerated++;
            results.details.push({
              byte_id: byte.id,
              title: byte.title,
              status: 'regenerated_tts',
            });
          } else {
            throw new Error('No audio URL or script found');
          }
        } catch (error) {
          console.error(`🔧 [repair] Failed to process byte ${byte.id}:`, error);
          results.failed++;
          results.details.push({
            byte_id: byte.id,
            title: byte.title,
            status: 'failed',
            error: error.message,
          });
        }
      }));
    }

    // Log audit
    await base44.asServiceRole.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'repair_audio_playback',
      details: {
        total: results.total,
        queued: results.queued,
        regenerated: results.regenerated,
        failed: results.failed,
        timestamp: new Date().toISOString(),
      },
    }).catch(console.error);

    console.log('🔧 [repair] Complete:', results);

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('🔧 [repair] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});