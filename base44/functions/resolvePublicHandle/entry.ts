import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { handle } = await req.json();

    if (!handle) {
      return Response.json({ 
        success: false, 
        error: 'HANDLE_REQUIRED' 
      }, { status: 400 });
    }

    // Normalize handle
    const normalized = handle
      .trim()
      .replace(/^@/, '')
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_.-]/g, '');

    console.log(`🔍 Resolving handle: ${handle} → ${normalized}`);

    // 1. Check channels first
    const channels = await base44.asServiceRole.entities.AiChannel.filter({ 
      handle: normalized 
    });

    if (channels.length > 0) {
      console.log(`✅ Found channel: ${channels[0].display_name}`);
      return Response.json({
        success: true,
        type: 'channel',
        profile: channels[0],
      });
    }

    // 2. Check users by username
    const profiles = await base44.asServiceRole.entities.UserProfile.list('-created_date', 1000);
    const userProfile = profiles.find(
      p => (p.username || '').toLowerCase().replace('@', '') === normalized
    );

    if (userProfile) {
      console.log(`✅ Found user: ${userProfile.display_name || userProfile.user_email}`);
      return Response.json({
        success: true,
        type: 'user',
        profile: userProfile,
      });
    }

    console.log(`❌ Handle not found: ${normalized}`);
    return Response.json({
      success: false,
      error: 'HANDLE_NOT_FOUND',
    }, { status: 404 });

  } catch (error) {
    console.error('❌ resolvePublicHandle error:', error);
    return Response.json({ 
      success: false, 
      error: error.message 
    }, { status: 500 });
  }
});