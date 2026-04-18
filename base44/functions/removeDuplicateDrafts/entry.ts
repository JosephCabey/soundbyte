import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

// Normalize text for comparison
function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .replace(/^(good morning|good evening|good afternoon|hello|hi there)[,.\s]*/i, '') // Remove greetings
    .replace(/[^\w\s']/g, ' ') // Remove punctuation except apostrophes
    .replace(/\s+/g, ' ') // Collapse whitespace
    .trim();
}

// Generate content fingerprint for duplicate detection
function contentFingerprint(draft) {
  const titleNorm = normalizeText(draft.title || '');
  const scriptPrefix = normalizeText((draft.script_text || '').substring(0, 250));
  return `${titleNorm}||${scriptPrefix}`;
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  
  try {
    // Check authentication (admin only)
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ 
        ok: false, 
        message: 'Admin access required' 
      }, { status: 403 });
    }

    // Parse request body
    const body = await req.json().catch(() => ({}));
    const scope = body.scope || 'ready';
    const channelId = body.channelId || null;

    console.log(`[removeDuplicates] Scope: ${scope}, ChannelId: ${channelId}`);

    // Fetch drafts based on scope
    let drafts = [];
    if (scope === 'ready') {
      drafts = await base44.asServiceRole.entities.AiByteDraft.filter(
        { status: 'approved' },
        '-created_date',
        500
      );
    } else if (scope === 'drafts') {
      drafts = await base44.asServiceRole.entities.AiByteDraft.filter(
        { status: 'draft' },
        '-created_date',
        500
      );
    } else {
      // All
      drafts = await base44.asServiceRole.entities.AiByteDraft.filter(
        {},
        '-created_date',
        500
      );
    }

    // Filter by channel if specified
    if (channelId) {
      drafts = drafts.filter(d => d.channel_id === channelId);
    }

    console.log(`[removeDuplicates] Found ${drafts.length} drafts in scope "${scope}"`);

    // Group by fingerprint
    const fingerprintMap = new Map();
    
    drafts.forEach(draft => {
      const fp = contentFingerprint(draft);
      if (!fingerprintMap.has(fp)) {
        fingerprintMap.set(fp, []);
      }
      fingerprintMap.get(fp).push(draft);
    });

    console.log(`[removeDuplicates] Found ${fingerprintMap.size} unique fingerprints`);

    // Identify duplicates
    const toDelete = [];
    const groups = [];
    let duplicateGroups = 0;

    for (const [fingerprint, items] of fingerprintMap.entries()) {
      if (items.length > 1) {
        duplicateGroups++;
        
        // Sort by created_date descending (newest first)
        items.sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
        
        // Keep the first (newest), delete the rest
        const kept = items[0];
        const removed = items.slice(1);
        
        removed.forEach(draft => {
          toDelete.push({
            id: draft.id,
            title: draft.title,
            created_date: draft.created_date,
            kept_instead_id: kept.id,
            kept_instead_title: kept.title,
            fingerprint: fingerprint.substring(0, 50) + '...'
          });
        });
        
        groups.push({
          fingerprint: fingerprint.substring(0, 50) + '...',
          keptId: kept.id,
          keptTitle: kept.title,
          removedIds: removed.map(r => r.id),
          removedCount: removed.length
        });
      }
    }

    console.log(`[removeDuplicates] Found ${toDelete.length} duplicates across ${duplicateGroups} groups`);

    // Delete duplicates
    const deleteResults = [];
    for (const draft of toDelete) {
      try {
        await base44.asServiceRole.entities.AiByteDraft.delete(draft.id);
        deleteResults.push({ id: draft.id, status: 'deleted' });
        console.log(`[removeDuplicates] Deleted ${draft.id}: "${draft.title}"`);
      } catch (error) {
        deleteResults.push({ id: draft.id, status: 'error', error: error.message });
        console.error(`[removeDuplicates] Failed to delete ${draft.id}:`, error.message);
      }
    }

    const deletedCount = deleteResults.filter(r => r.status === 'deleted').length;

    return Response.json({
      ok: true,
      message: deletedCount > 0 
        ? `Removed ${deletedCount} duplicate${deletedCount > 1 ? 's' : ''}` 
        : 'No duplicates found',
      scope,
      totalDrafts: drafts.length,
      uniqueFingerprints: fingerprintMap.size,
      duplicatesFound: toDelete.length,
      duplicatesDeleted: deletedCount,
      duplicateGroups,
      groups,
      details: toDelete.map(d => ({
        title: d.title,
        created: d.created_date,
        keptInsteadTitle: d.kept_instead_title,
        fingerprint: d.fingerprint
      }))
    });

  } catch (error) {
    console.error('[removeDuplicates] Error:', error);
    return Response.json({
      ok: false,
      message: 'Failed to remove duplicates',
      error: error.message
    }, { status: 500 });
  }
});