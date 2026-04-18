import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    console.log('[processDraftGeneration] Starting worker');

    // Get drafts that are in generating_assets status
    const generatingDrafts = await base44.asServiceRole.entities.AiByteDraft.filter({
      status: 'generating_assets',
    });

    if (generatingDrafts.length === 0) {
      console.log('[processDraftGeneration] No drafts to process');
      return Response.json({
        ok: true,
        processed: 0,
        message: 'No drafts to process',
      });
    }

    console.log('[processDraftGeneration] Found drafts', { count: generatingDrafts.length });

    // Process up to 3 at a time to avoid overload
    const toProcess = generatingDrafts.slice(0, 3);
    const results = [];

    for (const draft of toProcess) {
      try {
        console.log('[processDraftGeneration] Processing draft', { draft_id: draft.id });

        // If script is placeholder, generate it first
        if (draft.script_text === 'Generating content...' || !draft.script_text || draft.script_text.length < 50) {
          console.log('[processDraftGeneration] Generating script for draft', { draft_id: draft.id });
          
          const scriptResponse = await base44.asServiceRole.functions.invoke('generateChannelByte', {
            channelId: draft.channel_id,
          });

          if (scriptResponse.data?.ok && scriptResponse.data?.draft_id) {
            // Script was generated successfully, but generateChannelByte creates a new draft
            // We need to copy content to our existing draft
            const newDraft = await base44.asServiceRole.entities.AiByteDraft.filter({ 
              id: scriptResponse.data.draft_id 
            });
            
            if (newDraft[0]) {
              await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
                title: newDraft[0].title,
                script_text: newDraft[0].script_text,
                word_count: newDraft[0].word_count,
                estimated_seconds: newDraft[0].estimated_seconds,
                topics: newDraft[0].topics,
                sources: newDraft[0].sources,
              });
              
              // Delete the duplicate draft
              await base44.asServiceRole.entities.AiByteDraft.delete(newDraft[0].id);
            }
          }
        }

        // Generate assets (audio + artwork)
        console.log('[processDraftGeneration] Generating assets for draft', { draft_id: draft.id });
        
        const assetsResponse = await base44.asServiceRole.functions.invoke('generateDraftAssets', {
          draft_id: draft.id,
        });

        if (assetsResponse.data?.ok || assetsResponse.data?.success) {
          // Success - update to ready
          await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
            status: 'ready',
            generation_completed_at: new Date().toISOString(),
          });

          results.push({
            draft_id: draft.id,
            status: 'success',
          });

          console.log('[processDraftGeneration] Draft ready', { draft_id: draft.id });
        } else {
          throw new Error(assetsResponse.data?.message || 'Asset generation failed');
        }
      } catch (error) {
        console.error('[processDraftGeneration] Draft failed', { 
          draft_id: draft.id, 
          error: error.message 
        });

        await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
          status: 'failed',
          generation_error: error.message,
        });

        results.push({
          draft_id: draft.id,
          status: 'failed',
          error: error.message,
        });
      }
    }

    const successCount = results.filter(r => r.status === 'success').length;
    const failedCount = results.filter(r => r.status === 'failed').length;

    console.log('[processDraftGeneration] Complete', { 
      processed: toProcess.length, 
      success: successCount, 
      failed: failedCount 
    });

    return Response.json({
      ok: true,
      processed: toProcess.length,
      success: successCount,
      failed: failedCount,
      results,
    });

  } catch (error) {
    console.error('[processDraftGeneration] Error', { error: error.message, stack: error.stack });
    return Response.json({ 
      ok: false, 
      error: error.message 
    }, { status: 500 });
  }
});