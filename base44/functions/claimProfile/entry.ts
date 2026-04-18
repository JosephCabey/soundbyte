import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { token, username, password, avatar_url } = await req.json();

    if (!token || !username || !password) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Validate token
    const tokens = await base44.asServiceRole.entities.ClaimToken.filter({ token });
    if (tokens.length === 0 || tokens[0].used) {
      return Response.json({ error: 'Invalid or used token' }, { status: 400 });
    }

    const claimToken = tokens[0];

    // Check expiration
    const now = new Date();
    const expiresAt = new Date(claimToken.expires_at);
    if (now > expiresAt) {
      return Response.json({ error: 'Token expired' }, { status: 400 });
    }

    // Get pending user
    const pendingUsers = await base44.asServiceRole.entities.PendingUser.filter({ id: claimToken.pending_user_id });
    if (pendingUsers.length === 0 || pendingUsers[0].status !== 'pending') {
      return Response.json({ error: 'Invalid user status' }, { status: 400 });
    }

    const pendingUser = pendingUsers[0];

    // Check username availability
    const existingProfiles = await base44.asServiceRole.entities.UserProfile.filter({ username });
    if (existingProfiles.length > 0) {
      return Response.json({ error: 'Username already taken' }, { status: 400 });
    }

    // Create user profile
    await base44.asServiceRole.entities.UserProfile.create({
      user_email: pendingUser.email,
      username,
      display_name: `${pendingUser.first_name} ${pendingUser.last_name}`,
      avatar_url: avatar_url || '',
      bio: '',
    });

    // Update pending user status
    await base44.asServiceRole.entities.PendingUser.update(pendingUser.id, {
      status: 'claimed',
      claimed_at: new Date().toISOString(),
    });

    // Mark token as used
    await base44.asServiceRole.entities.ClaimToken.update(claimToken.id, {
      used: true,
      used_at: new Date().toISOString(),
    });

    return Response.json({
      success: true,
      role: pendingUser.role,
      email: pendingUser.email,
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});