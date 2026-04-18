import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { byte_id, script_text, title } = body;

    if (!byte_id) {
      return Response.json({ ok: false, error: 'byte_id required' }, { status: 400 });
    }

    // Fetch the byte
    const byte = await base44.entities.Byte.read(byte_id);

    if (!byte) {
      return Response.json({ ok: false, error: 'Byte not found' }, { status: 404 });
    }

    // Check ownership
    if (byte.user_id !== user.email) {
      return Response.json({ ok: false, error: 'Not authorized to publish this byte' }, { status: 403 });
    }

    // Update byte with edited content and publish
    await base44.entities.Byte.update(byte_id, {
      title: title || byte.title,
      script_text: script_text || byte.script_text,
      status: 'published',
      publishedAt: new Date().toISOString(),
    });

    return Response.json({ ok: true, message: 'Byte published successfully' });
  } catch (error) {
    console.error('Error in publishByteFromEditor:', error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
});