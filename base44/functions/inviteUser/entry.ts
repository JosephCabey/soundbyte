import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import { randomBytes } from 'node:crypto';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only admins/founders can invite
    if (user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin only' }, { status: 403 });
    }

    const { first_name, last_name, email, role } = await req.json();

    if (!first_name || !last_name || !email || !role) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Check if email already exists
    const existingPending = await base44.asServiceRole.entities.PendingUser.filter({ email });
    if (existingPending.length > 0 && existingPending[0].status === 'pending') {
      return Response.json({ error: 'User already invited' }, { status: 400 });
    }

    // Create pending user
    const pendingUser = await base44.asServiceRole.entities.PendingUser.create({
      first_name,
      last_name,
      email,
      role,
      status: 'pending',
      invited_by: user.email,
    });

    // Generate secure token
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    await base44.asServiceRole.entities.ClaimToken.create({
      token,
      pending_user_id: pendingUser.id,
      email,
      expires_at: expiresAt.toISOString(),
      used: false,
    });

    // Send email
    const claimUrl = `https://${req.headers.get('host')}/claim-profile?token=${token}`;
    
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: email,
      from_name: 'SoundByte Team',
      subject: 'Claim your SoundByte profile 🎧',
      body: `
Hi ${first_name},

You've been invited to join SoundByte! Click the link below to claim your profile:

${claimUrl}

This link expires in 7 days.

Welcome to the team!
- SoundByte
      `.trim(),
    });

    return Response.json({
      success: true,
      pending_user_id: pendingUser.id,
      expires_at: expiresAt.toISOString(),
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});