import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin only
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    console.log('🔧 [repair] Starting audio URL repair migration');

    // Fetch all published bytes
    const publishedBytes = await base44.asServiceRole.entities.Byte.filter({
      status: 'published',
    });

    console.log(`🔧 [repair] Found ${publishedBytes.length} published bytes`);

    const results = {
      total: publishedBytes.length,
      checked: 0,
      repaired: 0,
      failed: 0,
      skipped: 0,
      details: [],
    };

    for (const byte of publishedBytes) {
      results.checked++;
      const byteInfo = {
        id: byte.id,
        title: byte.title || 'Untitled',
        status: 'unknown',
        message: '',
      };

      try {
        // Check if audio_url exists and is accessible
        let needsRepair = false;
        
        if (!byte.audio_url && !byte.audio_file_url) {
          byteInfo.status = 'failed';
          byteInfo.message = 'No audio URL or file URL found';
          results.failed++;
          results.details.push(byteInfo);
          continue;
        }

        // If audio_url is missing, use audio_file_url
        const urlToCheck = byte.audio_url || byte.audio_file_url;
        
        if (!urlToCheck) {
          byteInfo.status = 'failed';
          byteInfo.message = 'No audio URL available';
          results.failed++;
          results.details.push(byteInfo);
          continue;
        }

        // Check accessibility
        try {
          const response = await fetch(urlToCheck, { method: 'HEAD' });
          if (!response.ok) {
            needsRepair = true;
            byteInfo.message = `Audio not accessible (HTTP ${response.status})`;
          }
        } catch (error) {
          needsRepair = true;
          byteInfo.message = `Audio check failed: ${error.message}`;
        }

        // If audio_url is missing but audio_file_url exists and is accessible, repair it
        if (!byte.audio_url && byte.audio_file_url) {
          needsRepair = true;
          byteInfo.message = 'Missing audio_url, using audio_file_url';
        }

        if (needsRepair && byte.audio_file_url) {
          // Try to repair by setting audio_url from audio_file_url
          try {
            const checkAudioFile = await fetch(byte.audio_file_url, { method: 'HEAD' });
            if (checkAudioFile.ok) {
              await base44.asServiceRole.entities.Byte.update(byte.id, {
                audio_url: byte.audio_file_url,
                audio_finalized: true,
                audio_finalized_at: new Date().toISOString(),
              });
              
              byteInfo.status = 'repaired';
              byteInfo.message += ' → Repaired using audio_file_url';
              results.repaired++;
              console.log(`🔧 [repaired] ${byte.id}: ${byteInfo.message}`);
            } else {
              byteInfo.status = 'failed';
              byteInfo.message += ' → audio_file_url also inaccessible';
              results.failed++;
            }
          } catch (error) {
            byteInfo.status = 'failed';
            byteInfo.message += ` → Repair failed: ${error.message}`;
            results.failed++;
          }
        } else if (needsRepair) {
          byteInfo.status = 'failed';
          byteInfo.message += ' → No fallback URL available';
          results.failed++;
        } else {
          byteInfo.status = 'ok';
          byteInfo.message = 'Audio URL accessible';
          results.skipped++;
        }

        if (byteInfo.status !== 'ok') {
          results.details.push(byteInfo);
        }

      } catch (error) {
        byteInfo.status = 'error';
        byteInfo.message = error.message;
        results.failed++;
        results.details.push(byteInfo);
      }
    }

    console.log('🔧 [repair] Migration complete:', results);

    // Log to audit log
    await base44.asServiceRole.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'repair_audio_urls',
      details: {
        total: results.total,
        repaired: results.repaired,
        failed: results.failed,
        skipped: results.skipped,
      },
    });

    return Response.json({
      success: true,
      results,
    });

  } catch (error) {
    console.error('🔧 [error] Migration failed:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});