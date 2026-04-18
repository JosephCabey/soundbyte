import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { byteTitle, channelHandle } = await req.json();

    if (!byteTitle || !channelHandle) {
      return Response.json({ error: 'byteTitle and channelHandle required' }, { status: 400 });
    }

    // Search for byte by title
    const bytes = await base44.asServiceRole.entities.Byte.filter({ title: byteTitle });
    const byte = bytes[0];

    if (!byte) {
      return Response.json({ error: `Byte with title "${byteTitle}" not found` }, { status: 404 });
    }

    // Fetch the channel
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ handle: channelHandle });
    const channel = channels[0];

    if (!channel) {
      return Response.json({ error: `Channel with handle "${channelHandle}" not found` }, { status: 404 });
    }

    // Update the byte
    await base44.asServiceRole.entities.Byte.update(byte.id, {
      channel_id: channel.id,
      channel_handle: channel.handle,
      channel_name: channel.display_name,
    });

    return Response.json({
      success: true,
      message: `Byte updated: @${channelHandle}`,
      byte: { id: byte.id, title: byteTitle, channel_handle: channelHandle },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});