import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    const body = await req.json();
    const { byteIds } = body;

    if (!byteIds || !Array.isArray(byteIds) || byteIds.length === 0) {
      return Response.json({ ok: true, fixed: 0, message: 'No bytes to normalize' });
    }

    const user = await base44.auth.me();
    if (!user || (user.role !== 'admin' && user.role !== 'founder')) {
      return Response.json({ ok: false, message: 'Admin access required' }, { status: 403 });
    }

    console.log('[normalizeBytes] Starting normalization', { count: byteIds.length });

    let fixedCount = 0;
    const repairs = [];

    for (const byteId of byteIds) {
      try {
        const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
        if (!bytes || bytes.length === 0) continue;

        const byte = bytes[0];
        const updates = {};
        let needsUpdate = false;
        let needsFeedBackfill = false;

        // Rule 1: If published_at exists but status !== "published"
        if (byte.publishedAt && byte.status !== 'published') {
          updates.status = 'published';
          updates.visibility = 'public';
          needsUpdate = true;
          
          repairs.push({
            byteId: byte.id,
            issue: 'status_mismatch',
            fix: 'Set status=published, visibility=public'
          });
          
          console.log('[normalizeBytes] Fixed status mismatch', { 
            byteId: byte.id, 
            oldStatus: byte.status,
            publishedAt: byte.publishedAt 
          });
        }

        // Rule 2: If status === "published" but publishedFeedId is null
        if (byte.status === 'published' && !byte.publishedFeedId) {
          needsFeedBackfill = true;
        }

        // Apply updates
        if (needsUpdate) {
          await base44.asServiceRole.entities.Byte.update(byte.id, updates);
          fixedCount++;
        }

        // Backfill Feed record if needed
        if (needsFeedBackfill) {
          try {
            // Check if Feed item already exists
            const existingFeed = await base44.asServiceRole.entities.Feed.filter({ byteId: byte.id });
            
            if (existingFeed.length === 0) {
              // Create Feed item
              const feedItem = await base44.asServiceRole.entities.Feed.create({
                byteId: byte.id,
                channelId: byte.ai_channel_id,
                title: byte.title,
                script: byte.script_text,
                audioUrl: byte.audio_url || byte.playback_url,
                coverArtUrl: byte.cover_image_url,
                createdAt: byte.publishedAt || byte.created_date,
                authorId: byte.user_id
              });

              // Update byte with Feed ID
              await base44.asServiceRole.entities.Byte.update(byte.id, {
                publishedFeedId: feedItem.id
              });

              repairs.push({
                byteId: byte.id,
                issue: 'missing_feed_record',
                fix: 'Created Feed item',
                feedId: feedItem.id
              });

              console.log('[normalizeBytes] Backfilled Feed record', { 
                byteId: byte.id, 
                feedId: feedItem.id 
              });

              fixedCount++;
            } else {
              // Feed exists, just link it
              await base44.asServiceRole.entities.Byte.update(byte.id, {
                publishedFeedId: existingFeed[0].id
              });

              repairs.push({
                byteId: byte.id,
                issue: 'missing_feed_link',
                fix: 'Linked existing Feed item',
                feedId: existingFeed[0].id
              });

              console.log('[normalizeBytes] Linked existing Feed record', { 
                byteId: byte.id, 
                feedId: existingFeed[0].id 
              });

              fixedCount++;
            }
          } catch (feedError) {
            console.error('[normalizeBytes] Feed backfill failed', { 
              byteId: byte.id, 
              error: feedError.message 
            });
            
            repairs.push({
              byteId: byte.id,
              issue: 'feed_backfill_failed',
              error: feedError.message
            });
          }
        }
      } catch (byteError) {
        console.error('[normalizeBytes] Failed to normalize byte', { 
          byteId, 
          error: byteError.message 
        });
      }
    }

    // Log repairs to Activity Monitor if any were made
    if (repairs.length > 0) {
      try {
        await base44.asServiceRole.entities.AiJobRun.create({
          channel_id: null,
          job_type: 'normalize_bytes',
          status: 'success',
          started_at: new Date().toISOString(),
          ended_at: new Date().toISOString(),
          logs: JSON.stringify({ repairs, count: fixedCount }),
          items_processed: fixedCount
        });
      } catch (logError) {
        console.error('[normalizeBytes] Failed to log repairs', { error: logError.message });
      }
    }

    console.log('[normalizeBytes] Normalization complete', { 
      total: byteIds.length, 
      fixed: fixedCount,
      repairs: repairs.length
    });

    return Response.json({ 
      ok: true, 
      fixed: fixedCount, 
      repairs,
      message: fixedCount > 0 ? `Fixed ${fixedCount} byte${fixedCount > 1 ? 's' : ''}` : 'All bytes are consistent'
    });

  } catch (error) {
    console.error('[normalizeBytes] Fatal error', { error: error.message });
    return Response.json({ 
      ok: false, 
      message: 'Normalization failed: ' + error.message 
    }, { status: 500 });
  }
});