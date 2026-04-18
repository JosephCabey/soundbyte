import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin-only
    if (!user || user.role !== 'admin') {
      return Response.json({ 
        success: false, 
        error: 'Admin access required' 
      }, { status: 403 });
    }

    console.log('🔧 Starting channel link repair...');

    // Find all published drafts
    const publishedDrafts = await base44.asServiceRole.entities.Draft.filter({
      status: 'published',
    });

    console.log(`Found ${publishedDrafts.length} published drafts`);

    let fixed = 0;
    let skipped = 0;
    let failed = 0;
    const errors = [];

    for (const draft of publishedDrafts) {
      try {
        if (!draft.publishedPostId) {
          skipped++;
          continue;
        }

        // Load the published byte
        const byte = await base44.asServiceRole.entities.Byte.get(draft.publishedPostId);
        if (!byte) {
          errors.push(`Draft ${draft.id}: Byte ${draft.publishedPostId} not found`);
          failed++;
          continue;
        }

        // Check if channel fields are missing or mismatched
        const needsRepair = 
          !byte.channel_id || 
          !byte.channel_handle || 
          byte.channel_id !== draft.channelId;

        if (!needsRepair) {
          skipped++;
          continue;
        }

        // Load the correct channel
        const channel = await base44.asServiceRole.entities.AiChannel.get(draft.channelId);
        if (!channel) {
          errors.push(`Draft ${draft.id}: Channel ${draft.channelId} not found`);
          failed++;
          continue;
        }

        // Repair the byte
        await base44.asServiceRole.entities.Byte.update(byte.id, {
          channel_id: channel.id,
          channel_handle: channel.handle,
          channel_name: channel.display_name,
          status: 'published',
          visibility: 'public',
        });

        // Update draft URL if needed
        const correctUrl = `/@${channel.handle}/bytes/${byte.public_id || byte.id}`;
        if (draft.publishedUrl !== correctUrl) {
          await base44.asServiceRole.entities.Draft.update(draft.id, {
            publishedUrl: correctUrl,
          });
        }

        console.log(`✅ Fixed byte ${byte.id} → @${channel.handle}`);
        fixed++;

      } catch (error) {
        console.error(`❌ Error fixing draft ${draft.id}:`, error);
        errors.push(`Draft ${draft.id}: ${error.message}`);
        failed++;
      }
    }

    console.log(`🎉 Repair complete: ${fixed} fixed, ${skipped} skipped, ${failed} failed`);

    return Response.json({
      success: true,
      total: publishedDrafts.length,
      fixed,
      skipped,
      failed,
      errors: errors.slice(0, 10), // First 10 errors
    });

  } catch (error) {
    console.error('fixPublishedChannelLinks error:', error);
    return Response.json({
      success: false,
      error: error.message,
    }, { status: 500 });
  }
});