import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { byteId, channelHandle } = await req.json();

    if (!byteId || !channelHandle) {
      return Response.json({ error: 'byteId and channelHandle required' }, { status: 400 });
    }

    // Fetch the byte
    const bytes = await base44.asServiceRole.entities.Byte.filter({ id: byteId });
    const byte = bytes[0];

    if (!byte) {
      return Response.json({ error: 'Byte not found' }, { status: 404 });
    }

    // Fetch the channel
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ handle: channelHandle });
    const channel = channels[0];

    if (!channel) {
      return Response.json({ error: `Channel with handle "${channelHandle}" not found` }, { status: 404 });
    }

    // Update the byte
    await base44.asServiceRole.entities.Byte.update(byteId, {
      channel_id: channel.id,
      channel_handle: channel.handle,
      channel_name: channel.display_name,
    });

    return Response.json({
      success: true,
      message: `Byte updated: channel_handle set to @${channelHandle}`,
      byte: { id: byteId, channel_handle: channelHandle, channel_name: channel.display_name },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});