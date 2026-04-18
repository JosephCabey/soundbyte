import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { audioUrl, byteId } = await req.json();

    if (!audioUrl) {
      return Response.json({ error: 'audioUrl is required' }, { status: 400 });
    }

    // Idempotency check: if playback URL already exists and is valid, skip processing
    if (byteId) {
      const existingByte = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
      if (existingByte.length > 0 && existingByte[0].playback_url) {
        // Verify the existing URL is still accessible
        try {
          const response = await fetch(existingByte[0].playback_url, { method: 'HEAD' });
          if (response.ok) {
            console.log('🎙️ [skip] Playback URL already exists and is valid');
            return Response.json({
              playback_url: existingByte[0].playback_url,
              finalized: true,
              audio_ready: true,
              skipped: true,
            });
          }
        } catch (e) {
          console.log('🎙️ [reprocess] Existing playback URL is invalid, reprocessing...');
        }
      }

      // Lock check: prevent concurrent finalization
      if (existingByte.length > 0 && existingByte[0].audio_lock) {
        const lockTime = existingByte[0].audio_lock_at ? new Date(existingByte[0].audio_lock_at) : null;
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

        // If lock is recent (< 5 minutes), reject
        if (lockTime && lockTime > fiveMinutesAgo) {
          console.log('🎙️ [locked] Finalization already in progress');
          return Response.json({ error: 'Finalization already in progress' }, { status: 409 });
        }
        // Otherwise, lock is stale - proceed
      }

      // Acquire lock
      await base44.asServiceRole.entities.Byte.update(byteId, {
        audio_lock: true,
        audio_lock_at: new Date().toISOString(),
      });
    }

    console.log('🎙️ [finalizing] Finalizing audio:', audioUrl);

    // Validate source audio exists and capture metadata
    let audioMetadata = {};
    let sourceAudioUrl = audioUrl;

    // If byteId provided, try to get audio_url or storage_key first
    if (byteId) {
      const byte = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
      if (byte.length > 0) {
        sourceAudioUrl = byte[0].audio_url || byte[0].storage_key || audioUrl;
        console.log('🎙️ [source] Using source audio:', sourceAudioUrl);
      }
    }

    try {
      const response = await fetch(sourceAudioUrl, { method: 'HEAD' });
      if (!response.ok) {
        throw new Error(`Source audio not accessible (HTTP ${response.status})`);
      }

      // Extract audio metadata
      const contentType = response.headers.get('content-type') || 'unknown';
      const contentLength = response.headers.get('content-length');
      const extension = sourceAudioUrl.split('.').pop()?.split('?')[0] || 'unknown';

      audioMetadata = {
        audio_mime_type: contentType,
        audio_file_extension: extension,
        audio_size_bytes: contentLength ? parseInt(contentLength, 10) : null,
      };

      console.log('🎙️ [metadata]', audioMetadata);
    } catch (error) {
      console.error('🎙️ [failed] Source audio validation failed:', error);
      return Response.json({ 
        error: 'Source audio not accessible. File may not exist.',
        details: error.message 
      }, { status: 400 });
    }

    // Mark as processing and increment attempts (preserve audio_url)
    if (byteId) {
      const byte = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
      const currentAttempts = byte[0]?.audio_attempts || 0;

      await base44.asServiceRole.entities.Byte.update(byteId, {
        audio_ready: false,
        audio_status: 'processing',
        audio_updated_at: new Date().toISOString(),
        audio_attempts: currentAttempts + 1,
        audio_error: null,
        ...audioMetadata,
      });
    }

    // Check if transcoding is needed
    const needsTranscoding = 
      audioMetadata.audio_mime_type?.includes('webm') || 
      audioMetadata.audio_mime_type?.includes('ogg') || 
      audioMetadata.audio_mime_type?.includes('opus') ||
      audioMetadata.audio_file_extension === 'webm' ||
      audioMetadata.audio_file_extension === 'ogg' ||
      audioMetadata.audio_file_extension === 'opus' ||
      (audioMetadata.audio_file_extension === 'mp3' && audioMetadata.audio_mime_type?.includes('octet-stream'));

    let playbackUrl = null;

    if (needsTranscoding) {
      console.log('🎙️ [transcode] Audio needs transcoding to iOS-compatible format...');

      try {
        // Trigger transcoding via backend function
        const transcodeResult = await base44.asServiceRole.functions.invoke('transcodeAudio', {
          audioUrl: sourceAudioUrl,
          byteId,
          targetFormat: 'mp3', // MP3 for best compatibility
        });

        if (transcodeResult.data?.playback_url) {
          playbackUrl = transcodeResult.data.playback_url;
          console.log('🎙️ [transcoded] Success:', playbackUrl);

          // Mark as ready on success and release lock
          if (byteId) {
            await base44.asServiceRole.entities.Byte.update(byteId, {
              playback_url: playbackUrl,
              audio_ready: true,
              audio_status: 'ready',
              audio_updated_at: new Date().toISOString(),
              audio_lock: false,
              audio_lock_at: null,
            });
          }
        }
      } catch (error) {
        console.error('🎙️ [transcode-error]', error);
        // Mark as failed - DO NOT overwrite audio_url
        if (byteId) {
          await base44.asServiceRole.entities.Byte.update(byteId, {
            audio_ready: false,
            audio_status: 'failed',
            audio_error: `Transcoding failed: ${error.message}`,
            audio_updated_at: new Date().toISOString(),
            audio_lock: false,
            audio_lock_at: null,
          });
        }
        throw error; // Propagate error
      }
    } else {
      // Already compatible format - use as playback URL
      console.log('🎙️ [compatible] Audio already in iOS-compatible format');
      playbackUrl = sourceAudioUrl;

      if (byteId) {
        await base44.asServiceRole.entities.Byte.update(byteId, {
          playback_url: sourceAudioUrl,
          audio_ready: true,
          audio_status: 'ready',
          audio_updated_at: new Date().toISOString(),
          audio_lock: false,
          audio_lock_at: null,
        });
      }
    }

    console.log('🎙️ [done] Audio finalized for byte:', byteId);

    return Response.json({
      playback_url: playbackUrl,
      finalized: true,
      audio_ready: true,
    });

  } catch (error) {
    console.error('🎙️ [error] Audio finalization failed:', error);

    // ALWAYS mark as failed and release lock to prevent stuck processing state
    const { byteId } = await req.json().catch(() => ({}));
    if (byteId) {
      try {
        await base44.asServiceRole.entities.Byte.update(byteId, {
          audio_status: 'failed',
          audio_error: error.message || 'Unknown error during finalization',
          audio_updated_at: new Date().toISOString(),
          audio_lock: false,
          audio_lock_at: null,
        });
        console.log('🎙️ [cleanup] Marked byte as failed to prevent stuck state');
      } catch (updateError) {
        console.error('Failed to update byte status:', updateError);
      }
    }

    return Response.json({ error: error.message }, { status: 500 });
  }
});