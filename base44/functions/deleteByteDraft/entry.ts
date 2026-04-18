import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { byteId } = await req.json();

    if (!byteId) {
      return Response.json({ error: 'byteId required' }, { status: 400 });
    }

    // Fetch the byte
    const bytes = await base44.entities.Byte.filter({ id: byteId });
    if (!bytes || bytes.length === 0) {
      return Response.json({ error: 'Byte not found' }, { status: 404 });
    }

    const byte = bytes[0];

    // Verify ownership
    if (byte.user_id !== user.email) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Only allow delete for drafts
    if (byte.status !== 'draft') {
      return Response.json({ error: 'Can only delete draft bytes' }, { status: 400 });
    }

    console.log(`🗑️ [delete_draft] User ${user.email} deleting byte ${byteId}`);

    // Delete all audio segments
    const segments = await base44.entities.AudioSegment.filter({ soundbyte_id: byteId });
    await Promise.all(segments.map(s => base44.entities.AudioSegment.delete(s.id)));

    // Delete the byte
    await base44.entities.Byte.delete(byteId);

    // Log audit
    await base44.entities.AdminAuditLog.create({
      actor_user_id: user.email,
      action: 'delete_byte_draft',
      target_user_id: user.email,
      details: { byteId }
    }).catch(() => {});

    console.log(`✅ [delete_draft] Byte ${byteId} deleted successfully`);

    return Response.json({ success: true });
  } catch (error) {
    console.error('Delete draft error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});