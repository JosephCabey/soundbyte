import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    // Verify admin access
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ 
        ok: false, 
        code: 'FORBIDDEN',
        message: 'Admin access required' 
      }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { includeHistoryNonPublic = false, scope = null } = body;

    console.log('[deleteAllGeneratedBytes] Starting', { includeHistoryNonPublic, scope });

    // Define deletion scope
    let deletableStatuses = [];
    
    if (scope === 'failed') {
      deletableStatuses = ['failed'];
    } else if (scope === 'review') {
      deletableStatuses = ['needs_review'];
    } else if (scope === 'ready') {
      deletableStatuses = ['ready'];
    } else {
      // Default: all non-published
      deletableStatuses = ['draft', 'needs_review', 'approved', 'failed'];
      if (includeHistoryNonPublic) {
        deletableStatuses.push('rejected', 'archived');
      }
    }

    // Fetch all drafts matching deletion criteria
    const allDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({});
    
    const draftsToDelete = allDrafts.filter(draft => {
      // Rule 1: Never delete if truly published (has valid published_byte_id or published_at)
      const isTrulyPublished = (draft.published_byte_id && draft.published_byte_id.length > 0) || draft.published_at;
      if (isTrulyPublished) {
        return false;
      }
      
      // Rule 2: Delete if status matches deletable statuses
      const isDeletableStatus = deletableStatuses.includes(draft.status);
      
      // Rule 3: Also delete 'published' status drafts that failed to link to a byte
      const isPublishedButNotLinked = draft.status === 'published' && !isTrulyPublished;
      
      return isDeletableStatus || isPublishedButNotLinked;
    });

    console.log('[deleteAllGeneratedBytes] Found drafts to delete', { 
      total: allDrafts.length,
      toDelete: draftsToDelete.length,
      statuses: deletableStatuses 
    });

    if (draftsToDelete.length === 0) {
      return Response.json({
        ok: true,
        code: 'OK',
        message: 'No bytes to delete',
        deletedCount: 0
      });
    }

    // Collect unique audio/artwork URLs to check for safe deletion
    const audioUrls = new Set();
    const artworkUrls = new Set();
    
    draftsToDelete.forEach(draft => {
      if (draft.audio_url) audioUrls.add(draft.audio_url);
      if (draft.tts_preview_url) audioUrls.add(draft.tts_preview_url);
      if (draft.artwork_url) artworkUrls.add(draft.artwork_url);
    });

    // Check if any of these URLs are referenced by non-deleted drafts or bytes
    const remainingDrafts = allDrafts.filter(d => !draftsToDelete.find(dtd => dtd.id === d.id));
    const publishedBytes = await base44.asServiceRole.entities.Byte.filter({ is_ai_generated: true });

    remainingDrafts.forEach(draft => {
      audioUrls.delete(draft.audio_url);
      audioUrls.delete(draft.tts_preview_url);
      artworkUrls.delete(draft.artwork_url);
    });

    publishedBytes.forEach(byte => {
      audioUrls.delete(byte.audio_url);
      audioUrls.delete(byte.playback_url);
      artworkUrls.delete(byte.cover_image_url);
    });

    console.log('[deleteAllGeneratedBytes] Safe to delete assets', { 
      audioFiles: audioUrls.size,
      artworkFiles: artworkUrls.size 
    });

    // Delete drafts in batches
    let deletedCount = 0;
    const batchSize = 50;
    
    for (let i = 0; i < draftsToDelete.length; i += batchSize) {
      const batch = draftsToDelete.slice(i, i + batchSize);
      
      await Promise.all(
        batch.map(draft => 
          base44.asServiceRole.entities.AiByteDraft.delete(draft.id)
            .catch(err => {
              console.error('[deleteAllGeneratedBytes] Failed to delete draft', { 
                id: draft.id, 
                error: err.message 
              });
            })
        )
      );
      
      deletedCount += batch.length;
      
      console.log('[deleteAllGeneratedBytes] Deleted batch', { 
        batch: Math.floor(i / batchSize) + 1,
        progress: `${deletedCount}/${draftsToDelete.length}` 
      });
      
      // Small delay between batches
      if (i + batchSize < draftsToDelete.length) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    // Note: File deletion from storage requires additional implementation
    // For now, we just delete the database records
    // TODO: Implement storage cleanup for orphaned audio/artwork files

    console.log('[deleteAllGeneratedBytes] Complete', { deletedCount });

    return Response.json({
      ok: true,
      code: 'OK',
      message: `Deleted ${deletedCount} bytes`,
      deletedCount,
      orphanedAudioFiles: audioUrls.size,
      orphanedArtworkFiles: artworkUrls.size
    });

  } catch (error) {
    console.error('[deleteAllGeneratedBytes] Error', { 
      error: error.message, 
      stack: error.stack 
    });
    
    return Response.json({
      ok: false,
      code: 'INTERNAL_ERROR',
      message: error.message
    }, { status: 500 });
  }
});