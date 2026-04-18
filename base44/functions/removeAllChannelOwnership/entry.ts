import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin-only check
    if (user?.role !== 'admin') {
      return Response.json(
        { error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const { userEmail } = await req.json();

    if (!userEmail) {
      return Response.json(
        { error: 'userEmail is required' },
        { status: 400 }
      );
    }

    // Get all channels and find ones owned by the user
    const allChannels = await base44.asServiceRole.entities.AiChannel.list();
    const channelsToUpdate = allChannels.filter(ch => 
      ch.owner_user_id === userEmail || ch.created_by === userEmail
    );

    if (channelsToUpdate.length === 0) {
      return Response.json({
        success: true,
        message: `No channels found for ${userEmail}`,
        count: 0,
        debug: {
          totalChannels: allChannels.length,
          sampleOwnerIds: allChannels.slice(0, 3).map(ch => ({ name: ch.display_name, owner_user_id: ch.owner_user_id, created_by: ch.created_by }))
        }
      });
    }

    // Remove ownership from all channels
    const updatePromises = channelsToUpdate.map(channel =>
      base44.asServiceRole.entities.AiChannel.update(channel.id, {
        owner_user_id: null,
      })
    );

    await Promise.all(updatePromises);

    return Response.json({
      success: true,
      message: `Ownership removed from ${channelsToUpdate.length} channel(s)`,
      count: channelsToUpdate.length,
      channels: channelsToUpdate.map(ch => ({
        id: ch.id,
        name: ch.display_name,
        handle: ch.handle,
      })),
    });
  } catch (error) {
    return Response.json(
      { error: error.message },
      { status: 500 }
    );
  }
});