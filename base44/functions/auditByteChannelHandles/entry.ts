import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    // Admin-only
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const { fixMismatches = false, includeDetails = true } = await req.json();

    // Fetch all published bytes
    const allBytes = await base44.asServiceRole.entities.Byte.list();
    const publishedBytes = allBytes.filter(b => b.status === 'published' && !b.deleted_at);

    const results = {
      totalBytes: publishedBytes.length,
      totalChannels: 0,
      mismatchesFound: 0,
      mismatchesList: [],
      fixedCount: 0,
      errors: [],
    };

    // Fetch all channels for lookup
    const allChannels = await base44.asServiceRole.entities.AiChannel.list();
    const channelMap = {};
    allChannels.forEach(ch => {
      channelMap[ch.id] = ch;
    });
    results.totalChannels = allChannels.length;

    // Check each byte
    for (const byte of publishedBytes) {
      if (!byte.channel_id) {
        // Byte has no channel assigned (published as user, not channel)
        continue;
      }

      const channel = channelMap[byte.channel_id];
      if (!channel) {
        results.mismatchesList.push({
          byteId: byte.id,
          title: byte.title,
          issue: 'ORPHANED_CHANNEL_ID',
          byte_channel_id: byte.channel_id,
          byte_channel_handle: byte.channel_handle,
          reason: `Channel with ID ${byte.channel_id} does not exist`,
        });
        results.mismatchesFound++;
        continue;
      }

      // Check if byte.channel_handle matches channel.handle
      if (byte.channel_handle !== channel.handle) {
        results.mismatchesList.push({
          byteId: byte.id,
          title: byte.title,
          issue: 'HANDLE_MISMATCH',
          byte_channel_handle: byte.channel_handle,
          expected_channel_handle: channel.handle,
          channel_id: byte.channel_id,
          channel_name: channel.display_name,
          reason: `Byte has handle "${byte.channel_handle}" but channel has handle "${channel.handle}"`,
        });
        results.mismatchesFound++;

        // Fix if requested
        if (fixMismatches) {
          try {
            await base44.asServiceRole.entities.Byte.update(byte.id, {
              channel_handle: channel.handle,
            });
            results.fixedCount++;
          } catch (err) {
            results.errors.push({
              byteId: byte.id,
              action: 'FIX_ATTEMPT',
              error: err.message,
            });
          }
        }
      }
    }

    // Sort mismatches by issue type
    results.mismatchesList.sort((a, b) => {
      if (a.issue !== b.issue) {
        return a.issue.localeCompare(b.issue);
      }
      return a.byteId.localeCompare(b.byteId);
    });

    // Compact summary
    if (!includeDetails) {
      results.mismatchesList = undefined;
    }

    return Response.json({
      success: true,
      audit: results,
      message: `Audit complete: ${results.mismatchesFound} mismatches found${fixMismatches ? `, ${results.fixedCount} fixed` : ''}`,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});