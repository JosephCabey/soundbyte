import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { handle, byteIds } = await req.json();

    if (!handle || !byteIds || !Array.isArray(byteIds)) {
      return Response.json({ 
        success: false, 
        error: 'handle and byteIds array required' 
      }, { status: 400 });
    }

    // Load channel
    const channels = await base44.entities.AiChannel.filter({ handle });
    const channel = channels[0];

    if (!channel) {
      return Response.json({ success: false, error: 'Channel not found' }, { status: 404 });
    }

    // Permission check: admin or channel owner
    if (user.role !== 'admin' && channel.created_by !== user.email) {
      return Response.json({ 
        success: false, 
        error: 'Only channel owner or admin can reorder bytes' 
      }, { status: 403 });
    }

    // Update displayOrder for each byte
    const updates = [];
    for (let i = 0; i < byteIds.length; i++) {
      const byteId = byteIds[i];
      updates.push(
        base44.asServiceRole.entities.Byte.update(byteId, {
          displayOrder: i,
        })
      );
    }

    await Promise.all(updates);

    console.log(`✅ Reordered ${byteIds.length} bytes for @${handle}`);

    return Response.json({
      success: true,
      message: `Reordered ${byteIds.length} bytes`,
      updated: byteIds.length,
    });

  } catch (error) {
    console.error('reorderChannelBytes error:', error);
    return Response.json({
      success: false,
      error: error.message,
    }, { status: 500 });
  }
});