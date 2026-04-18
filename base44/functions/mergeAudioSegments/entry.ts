import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { byte_id } = await req.json();

    // Fetch the byte
    const bytes = await base44.entities.Byte.filter({ id: byte_id });
    const byte = bytes[0];

    if (!byte) {
      return Response.json({ error: 'Byte not found' }, { status: 404 });
    }

    // Check if user owns this byte
    if (byte.user_id !== user.email) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    // If no segments, return original audio
    if (!byte.audio_segments || byte.audio_segments.length === 0) {
      return Response.json({
        merged_audio_url: byte.audio_file_url,
        duration_seconds: byte.duration_seconds,
      });
    }

    // Build list of all audio files in order
    const audioFiles = [
      { url: byte.audio_file_url, insert_at: 0 },
      ...byte.audio_segments.map(seg => ({
        url: seg.audio_url,
        insert_at: seg.insert_at_seconds,
      }))
    ].sort((a, b) => a.insert_at - b.insert_at);

    // For now, return the original audio + segments info
    // In production, you'd use ffmpeg or similar to actually merge
    // For MVP, we'll use the first audio file as merged (client-side merging alternative)
    
    // Calculate total duration
    let totalDuration = byte.duration_seconds || 0;
    if (byte.audio_segments && byte.audio_segments.length > 0) {
      totalDuration = byte.audio_segments.reduce(
        (sum, seg) => sum + (seg.duration_seconds || 0),
        totalDuration
      );
    }

    // Return segment info for client-side sequential playback
    return Response.json({
      audio_files: audioFiles,
      total_duration: totalDuration,
      needs_client_merge: true,
    });
  } catch (error) {
    console.error('Merge error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});