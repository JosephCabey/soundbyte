import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { token } = await req.json();

    if (!token) {
      return Response.json({ valid: false, reason: 'No token provided' });
    }

    // Find token
    const tokens = await base44.asServiceRole.entities.ClaimToken.filter({ token });
    if (tokens.length === 0) {
      return Response.json({ valid: false, reason: 'Token not found' });
    }

    const claimToken = tokens[0];

    // Check if already used
    if (claimToken.used) {
      return Response.json({ valid: false, reason: 'Token already used' });
    }

    // Check expiration
    const now = new Date();
    const expiresAt = new Date(claimToken.expires_at);
    if (now > expiresAt) {
      return Response.json({ valid: false, reason: 'Token expired' });
    }

    // Get pending user
    const pendingUsers = await base44.asServiceRole.entities.PendingUser.filter({ id: claimToken.pending_user_id });
    if (pendingUsers.length === 0) {
      return Response.json({ valid: false, reason: 'User not found' });
    }

    const pendingUser = pendingUsers[0];

    if (pendingUser.status !== 'pending') {
      return Response.json({ valid: false, reason: 'Profile already claimed' });
    }

    return Response.json({
      valid: true,
      pendingUser: {
        first_name: pendingUser.first_name,
        last_name: pendingUser.last_name,
        email: pendingUser.email,
        role: pendingUser.role,
      },
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});