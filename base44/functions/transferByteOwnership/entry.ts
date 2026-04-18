import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { byteId, channelHandle } = await req.json();

    if (!byteId || !channelHandle) {
      return Response.json({ error: 'Missing required fields: byteId, channelHandle' }, { status: 400 });
    }

    // Get the byte to transfer
    const bytes = await base44.entities.Byte.filter({ id: byteId });
    if (bytes.length === 0) {
      return Response.json({ error: 'Byte not found' }, { status: 404 });
    }

    const byte = bytes[0];

    // Get the AI channel
    const channels = await base44.entities.AiChannel.filter({ handle: channelHandle });
    if (channels.length === 0) {
      return Response.json({ error: `AI channel "${channelHandle}" not found` }, { status: 404 });
    }

    const channel = channels[0];

    // Transfer byte to AI channel - set ALL channel fields
    await base44.entities.Byte.update(byte.id, {
      channel_id: channel.id, // PRIMARY: New owner
      channel_handle: channel.handle, // FALLBACK: For backward compatibility
      channel_name: channel.display_name,
      ai_channel_id: channel.id,
      is_ai_generated: true,
      published_as: 'channel',
      ownerType: 'channel',
      ownerHandle: channel.handle,
      handle: channel.handle,
    });

    return Response.json({
      success: true,
      message: `Byte transferred to @${channelHandle}`,
      byte_id: byte.id,
      channel_id: channel.id
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});