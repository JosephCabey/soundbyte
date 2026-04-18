import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Find drafts with status = "queued" (limit 5)
    const queuedDrafts = await base44.asServiceRole.entities.Draft.filter({
      status: 'queued'
    }, '-created_date', 5);

    if (queuedDrafts.length === 0) {
      return Response.json({
        success: true,
        processed: 0,
        succeeded: 0,
        failed: 0,
        message: 'No queued drafts to process',
      });
    }

    let succeeded = 0;
    let failed = 0;

    // Process each draft
    for (const draft of queuedDrafts) {
      try {
        // Set status to processing
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'processing',
        });

        // Call runDraftPipeline
        const response = await base44.asServiceRole.functions.invoke('runDraftPipeline', {
          draftId: draft.id,
        });

        if (response.data.success) {
          succeeded++;
          console.log(`✅ Successfully processed draft ${draft.id}`);
        } else {
          failed++;
          console.log(`❌ Failed to process draft ${draft.id}: ${response.data.error}`);
        }
      } catch (error) {
        failed++;
        console.error(`❌ Error processing draft ${draft.id}:`, error);
        
        // Mark draft as failed
        await base44.asServiceRole.entities.Draft.update(draft.id, {
          status: 'failed',
          errorMessage: error.message,
        });
      }
    }

    return Response.json({
      success: true,
      processed: queuedDrafts.length,
      succeeded,
      failed,
      message: `Processed ${queuedDrafts.length} drafts: ${succeeded} succeeded, ${failed} failed`,
    });

  } catch (error) {
    console.error('processQueuedDrafts error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});