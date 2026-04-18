import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { byteId } = await req.json();

    if (!byteId) {
      return Response.json({ error: 'byteId is required' }, { status: 400 });
    }

    // Get the byte
    const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
    if (bytes.length === 0) {
      return Response.json({ error: 'Byte not found' }, { status: 404 });
    }

    const byte = bytes[0];

    // Safety: Don't overwrite existing working audio
    if (byte.audio_url && byte.audio_url.trim() !== '') {
      try {
        const checkResponse = await fetch(byte.audio_url, { method: 'HEAD' });
        if (checkResponse.ok) {
          return Response.json({ 
            success: false, 
            message: 'Audio already exists and is accessible' 
          });
        }
      } catch (e) {
        console.log('Existing audio_url is broken, proceeding with recovery...');
      }
    }

    // Check if this Byte is recoverable (has waveform or duration but missing audio)
    const isRecoverable = (byte.duration_seconds > 0 || byte.waveform_data) && 
                         (!byte.audio_url || byte.audio_url.trim() === '');

    if (!isRecoverable) {
      return Response.json({ 
        success: false, 
        message: 'Byte does not appear to be recoverable' 
      });
    }

    console.log('🔍 [recover] Attempting to recover audio for byte:', byteId);

    // Strategy 1: Check temp_audio_url (might still be valid)
    if (byte.temp_audio_url) {
      try {
        const response = await fetch(byte.temp_audio_url, { method: 'HEAD' });
        if (response.ok) {
          console.log('✅ [recover] Found valid temp_audio_url');
          await base44.asServiceRole.entities.Byte.update(byteId, {
            audio_url: byte.temp_audio_url,
            audio_status: 'ready',
            audio_ready: true,
          });

          // Log recovery
          await base44.asServiceRole.entities.AdminAuditLog.create({
            actor_user_id: user.email,
            action: 'audio_recovery',
            target_user_id: byte.user_id,
            details: {
              byte_id: byteId,
              recovery_method: 'temp_audio_url',
              audio_url: byte.temp_audio_url,
            },
          });

          return Response.json({ 
            success: true, 
            message: 'Audio recovered successfully',
            audio_url: byte.temp_audio_url,
          });
        }
      } catch (e) {
        console.log('temp_audio_url not accessible');
      }
    }

    // Strategy 2: Check storage_key
    if (byte.storage_key) {
      // Construct potential URL from storage key
      const storageUrl = `https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/${byte.storage_key}`;
      try {
        const response = await fetch(storageUrl, { method: 'HEAD' });
        if (response.ok) {
          console.log('✅ [recover] Found valid storage_key audio');
          await base44.asServiceRole.entities.Byte.update(byteId, {
            audio_url: storageUrl,
            audio_status: 'ready',
            audio_ready: true,
          });

          // Log recovery
          await base44.asServiceRole.entities.AdminAuditLog.create({
            actor_user_id: user.email,
            action: 'audio_recovery',
            target_user_id: byte.user_id,
            details: {
              byte_id: byteId,
              recovery_method: 'storage_key',
              audio_url: storageUrl,
            },
          });

          return Response.json({ 
            success: true, 
            message: 'Audio recovered successfully',
            audio_url: storageUrl,
          });
        }
      } catch (e) {
        console.log('storage_key URL not accessible');
      }
    }

    // Strategy 3: Search for orphaned audio by user and timestamp
    // This would require listing storage files, which is complex
    // For now, mark as unable to recover
    console.log('❌ [recover] Unable to locate audio file');

    return Response.json({ 
      success: false, 
      message: 'Unable to locate original audio file. It may have been deleted or expired.' 
    });

  } catch (error) {
    console.error('🔍 [error] Audio recovery failed:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});