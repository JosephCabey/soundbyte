import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Fetch all published bytes
    const publishedBytes = await base44.asServiceRole.entities.Byte.filter({ 
      status: 'published',
      visibility: 'public'
    }, '-created_date', 100);

    const healthReport = [];

    for (const byte of publishedBytes) {
      const entry = {
        id: byte.id,
        title: byte.title || byte.caption_text?.substring(0, 50) || 'Untitled',
        status: byte.status,
        audio_url: byte.audio_url || null,
        merged_audio_url: byte.merged_audio_url || null,
        audio_file_url: byte.audio_file_url || null,
        storage_key: byte.storage_key || null,
        has_audio_url: !!byte.audio_url,
        has_audio_file_url: !!byte.audio_file_url,
        has_merged_audio_url: !!byte.merged_audio_url,
        audio_mime_type: byte.audio_mime_type || null,
        audio_file_extension: byte.audio_file_extension || null,
        audio_codec: byte.audio_codec || null,
        audio_size_bytes: byte.audio_size_bytes || null,
        user_id: byte.user_id,
        created_date: byte.created_date,
        type: byte.type,
        is_ai_generated: byte.is_ai_generated,
      };

      // Check if audio URL is accessible and validate headers (check all possible fields)
      const urlToCheck = byte.playback_url || byte.audio_url || byte.audio_file_url || 
                         byte.merged_audio_url || byte.public_playback_url || byte.temp_audio_url;
      
      if (urlToCheck) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
          
          const response = await fetch(urlToCheck, { 
            method: 'HEAD',
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          
          // Extract headers
          const headers = {
            contentType: response.headers.get('content-type'),
            acceptRanges: response.headers.get('accept-ranges'),
            contentLength: response.headers.get('content-length'),
            accessControlAllowOrigin: response.headers.get('access-control-allow-origin'),
          };
          
          // Validate headers
          const headerIssues = [];
          
          if (!headers.contentType) {
            headerIssues.push('Missing Content-Type');
          } else {
            // Check if Content-Type matches file extension
            const ext = byte.audio_file_extension || urlToCheck.split('.').pop()?.split('?')[0]?.toLowerCase();
            if (ext === 'm4a' && !headers.contentType.includes('audio/mp4')) {
              headerIssues.push(`Wrong Content-Type for .m4a: ${headers.contentType} (expected audio/mp4)`);
            } else if (ext === 'mp3' && !headers.contentType.includes('audio/mpeg')) {
              headerIssues.push(`Wrong Content-Type for .mp3: ${headers.contentType} (expected audio/mpeg)`);
            }
          }
          
          if (!headers.acceptRanges || headers.acceptRanges === 'none') {
            headerIssues.push('Missing Accept-Ranges (required for iOS seeking)');
          }
          
          if (!headers.contentLength) {
            headerIssues.push('Missing Content-Length');
          }
          
          entry.audio_accessible = response.ok;
          entry.audio_status_code = response.status;
          entry.headers = headers;
          entry.headers_valid = response.ok && headerIssues.length === 0;
          entry.header_issues = headerIssues.length > 0 ? headerIssues : null;
          
          if (!response.ok) {
            entry.audio_error = `HTTP ${response.status}`;
          } else if (headerIssues.length > 0) {
            entry.audio_error = headerIssues.join('; ');
          }
        } catch (error) {
          entry.audio_accessible = false;
          entry.audio_error = error.name === 'AbortError' ? 'Request timeout' : error.message;
          entry.headers = null;
          entry.headers_valid = false;
        }
      } else {
        entry.audio_accessible = false;
        entry.audio_error = 'No audio URL found';
        entry.headers = null;
        entry.headers_valid = false;
      }

      healthReport.push(entry);
    }

    // Summary stats
    const totalBytes = healthReport.length;
    const withAudioUrl = healthReport.filter(b => b.has_audio_url).length;
    const withAudioFileUrl = healthReport.filter(b => b.has_audio_file_url).length;
    const accessible = healthReport.filter(b => b.audio_accessible).length;
    const broken = healthReport.filter(b => !b.audio_accessible).length;
    const withValidHeaders = healthReport.filter(b => b.headers_valid).length;
    const withHeaderIssues = healthReport.filter(b => b.audio_accessible && !b.headers_valid).length;

    return Response.json({
      summary: {
        total_published_bytes: totalBytes,
        with_audio_url: withAudioUrl,
        with_audio_file_url: withAudioFileUrl,
        accessible_audio: accessible,
        broken_audio: broken,
        with_valid_headers: withValidHeaders,
        with_header_issues: withHeaderIssues,
        health_percentage: totalBytes > 0 ? Math.round((accessible / totalBytes) * 100) : 0,
        headers_health_percentage: totalBytes > 0 ? Math.round((withValidHeaders / totalBytes) * 100) : 0,
      },
      bytes: healthReport,
    });

  } catch (error) {
    console.error('Playback health check failed:', error);
    return Response.json({ 
      error: error.message,
      summary: {
        total_published_bytes: 0,
        with_audio_url: 0,
        with_audio_file_url: 0,
        accessible_audio: 0,
        broken_audio: 0,
        with_valid_headers: 0,
        with_header_issues: 0,
        health_percentage: 0,
        headers_health_percentage: 0,
      },
      bytes: []
    }, { status: 200 });
  }
});