import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { byte_id } = await req.json();

    // Get the published byte
    const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byte_id });
    if (!bytes || bytes.length === 0) {
      throw new Error('Byte not found');
    }
    const byte = bytes[0];

    // Find the draft that created this byte
    const drafts = await base44.asServiceRole.entities.AiByteDraft.filter({ 
      published_byte_id: byte_id 
    });
    
    if (drafts && drafts.length > 0) {
      const draft = drafts[0];
      
      // Reset draft to approved status
      await base44.asServiceRole.entities.AiByteDraft.update(draft.id, {
        status: 'approved',
        published_byte_id: null
      });
    }

    // Delete the published byte
    await base44.asServiceRole.entities.Byte.delete(byte_id);

    // Update channel stats
    if (byte.ai_channel_id) {
      const profiles = await base44.asServiceRole.entities.UserProfile.filter({ 
        user_email: byte.user_id 
      });
      if (profiles && profiles.length > 0) {
        const profile = profiles[0];
        await base44.asServiceRole.entities.UserProfile.update(profile.id, {
          bytes_count: Math.max(0, (profile.bytes_count || 1) - 1)
        });
      }
    }

    return Response.json({ 
      success: true,
      message: 'Byte unpublished successfully'
    });

  } catch (error) {
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});