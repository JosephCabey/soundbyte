import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

/**
 * Debug byte channel fields to see what's populated
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin' && user?.role !== 'founder') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { byteIds } = await req.json();

    const results = [];
    
    if (byteIds && byteIds.length > 0) {
      // Specific bytes
      for (const id of byteIds) {
        const bytes = await base44.asServiceRole.entities.Byte.filter({ id });
        if (bytes[0]) {
          const b = bytes[0];
          results.push({
            id: b.id,
            title: b.title,
            channel_id: b.channel_id || null,
            channel_handle: b.channel_handle || null,
            channel_name: b.channel_name || null,
            ai_channel_id: b.ai_channel_id || null,
            published_as: b.published_as || null,
            ownerType: b.ownerType || null,
            ownerHandle: b.ownerHandle || null,
            handle: b.handle || null,
            user_id: b.user_id,
            status: b.status,
          });
        }
      }
    } else {
      // All bytes
      const allBytes = await base44.asServiceRole.entities.Byte.list('-created_date', 50);
      results.push(...allBytes.map(b => ({
        id: b.id,
        title: b.title?.slice(0, 40),
        channel_id: b.channel_id || null,
        channel_handle: b.channel_handle || null,
        channel_name: b.channel_name || null,
        ai_channel_id: b.ai_channel_id || null,
        published_as: b.published_as || null,
        ownerType: b.ownerType || null,
        ownerHandle: b.ownerHandle || null,
        handle: b.handle || null,
        user_id: b.user_id,
        status: b.status,
      })));
    }

    return Response.json({
      success: true,
      count: results.length,
      bytes: results,
    });

  } catch (error) {
    console.error('Debug error:', error);
    return Response.json({ 
      error: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
});