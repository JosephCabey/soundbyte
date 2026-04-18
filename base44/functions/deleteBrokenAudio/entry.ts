import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Fetch all published bytes
    const allBytes = await base44.asServiceRole.entities.Byte.filter({ 
      status: 'published',
      visibility: 'public'
    });

    // Filter bytes with no audio URL
    const brokenBytes = allBytes.filter(byte => 
      !byte.audio_url && !byte.playback_url
    );

    console.log(`Found ${brokenBytes.length} broken bytes to delete`);

    // Delete all broken bytes
    const deletePromises = brokenBytes.map(byte => 
      base44.asServiceRole.entities.Byte.delete(byte.id)
    );

    await Promise.all(deletePromises);

    // Log audit entry
    await base44.asServiceRole.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'delete_broken_audio',
      details: {
        bytes_deleted: brokenBytes.length,
        byte_ids: brokenBytes.map(b => b.id),
        timestamp: new Date().toISOString(),
      },
    });

    return Response.json({ 
      ok: true, 
      deleted: brokenBytes.length,
      byte_ids: brokenBytes.map(b => b.id)
    });

  } catch (error) {
    console.error('Delete broken audio error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});