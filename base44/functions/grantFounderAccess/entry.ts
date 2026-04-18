import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only super_admin can grant founder access
    if (user.role !== 'super_admin') {
      return Response.json({ error: 'Only super admins can grant founder access' }, { status: 403 });
    }

    const { email } = await req.json();

    if (!email) {
      return Response.json({ error: 'Email required' }, { status: 400 });
    }

    // Update user role to founder
    await base44.asServiceRole.entities.User.update(email, {
      role: 'founder'
    });

    return Response.json({ success: true, message: `${email} is now a founder` });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});